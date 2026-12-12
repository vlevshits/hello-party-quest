#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::cell::RefCell;
use std::rc::Rc;
use std::sync::Arc;
use std::time::Duration;

use gpui::{
    App, Application, Bounds, KeyBinding, Menu, MenuItem, SystemMenuType, Timer, TitlebarOptions,
    WindowBounds, WindowHandle, WindowOptions, actions, prelude::*, px, size,
};
use quest_driver_app::mcp_proxy::{parse_port_arg, run_stdio_proxy_blocking};
use quest_driver_app::runtime::DriverRuntime;
use quest_driver_app::tray::{TrayAction, TrayController};
use quest_driver_app::ui::DriverAppView;

actions!(
    quest_driver,
    [
        ShowWindow,
        CloseWindow,
        HideApp,
        HideOtherApps,
        ShowAllApps,
        RestoreStandbyAction,
        QuitApp
    ]
);

fn open_main_window(
    runtime: Arc<DriverRuntime>,
    cx: &mut App,
) -> Option<WindowHandle<DriverAppView>> {
    let bounds = Bounds::centered(None, size(px(1080.0), px(720.0)), cx);
    cx.open_window(
        WindowOptions {
            window_bounds: Some(WindowBounds::Windowed(bounds)),
            window_min_size: Some(size(px(880.0), px(580.0))),
            titlebar: Some(TitlebarOptions {
                title: Some("Quest Hub Driver".into()),
                appears_transparent: false,
                ..Default::default()
            }),
            is_resizable: true,
            is_minimizable: true,
            ..Default::default()
        },
        |window, cx| cx.new(|cx| DriverAppView::new(Arc::clone(&runtime), window, cx)),
    )
    .ok()
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.iter().any(|a| a == "--mcp") {
        let port = parse_port_arg(&args);
        std::process::exit(run_stdio_proxy_blocking(port));
    }

    let runtime = DriverRuntime::start();
    let app = Application::new();
    let main_handle: Rc<RefCell<Option<WindowHandle<DriverAppView>>>> =
        Rc::new(RefCell::new(None));

    {
        let main_handle = Rc::clone(&main_handle);
        let runtime = Arc::clone(&runtime);
        app.on_reopen(move |cx: &mut App| {
            if cx.windows().is_empty() {
                *main_handle.borrow_mut() = open_main_window(Arc::clone(&runtime), cx);
            }
            cx.activate(true);
        });
    }

    app.run(move |cx: &mut App| {
        cx.bind_keys([
            KeyBinding::new("cmd-q", QuitApp, None),
            KeyBinding::new("cmd-h", HideApp, None),
            KeyBinding::new("cmd-alt-h", HideOtherApps, None),
            KeyBinding::new("cmd-w", CloseWindow, None),
        ]);

        cx.on_action(|_: &QuitApp, cx: &mut App| {
            cx.quit();
        });
        cx.on_action(|_: &HideApp, cx: &mut App| {
            cx.hide();
        });
        cx.on_action(|_: &HideOtherApps, cx: &mut App| {
            cx.hide_other_apps();
        });
        cx.on_action(|_: &ShowAllApps, cx: &mut App| {
            cx.unhide_other_apps();
        });
        {
            let main_handle = Rc::clone(&main_handle);
            let runtime = Arc::clone(&runtime);
            cx.on_action(move |_: &ShowWindow, cx: &mut App| {
                if cx.windows().is_empty() {
                    *main_handle.borrow_mut() = open_main_window(Arc::clone(&runtime), cx);
                }
                cx.activate(true);
            });
        }
        {
            let main_handle = Rc::clone(&main_handle);
            cx.on_action(move |_: &CloseWindow, cx: &mut App| {
                if let Some(handle) = *main_handle.borrow() {
                    let _ = handle.update(cx, |_, window, _| {
                        window.remove_window();
                    });
                }
                *main_handle.borrow_mut() = None;
            });
        }
        {
            let runtime = Arc::clone(&runtime);
            cx.on_action(move |_: &RestoreStandbyAction, _| {
                let engine = Arc::clone(&runtime.engine);
                runtime.tokio_rt.spawn(async move {
                    let _ = engine.restore_standby().await;
                });
            });
        }

        cx.set_menus(vec![
            Menu {
                name: "Quest Hub Driver".into(),
                items: vec![
                    MenuItem::os_submenu("Services", SystemMenuType::Services),
                    MenuItem::separator(),
                    MenuItem::action("Hide Quest Hub Driver", HideApp),
                    MenuItem::action("Hide Others", HideOtherApps),
                    MenuItem::action("Show All", ShowAllApps),
                    MenuItem::separator(),
                    MenuItem::action("Quit Quest Hub Driver", QuitApp),
                ],
            },
            Menu {
                name: "Hardware".into(),
                items: vec![MenuItem::action("Restore Standby", RestoreStandbyAction)],
            },
            Menu {
                name: "Window".into(),
                items: vec![
                    MenuItem::action("Show Window", ShowWindow),
                    MenuItem::action("Close Window", CloseWindow),
                ],
            },
        ]);

        if let Some(handle) = open_main_window(Arc::clone(&runtime), cx) {
            *main_handle.borrow_mut() = Some(handle);
        }
        cx.activate(true);

        // Closing the window hides the UI to the menu bar / tray without stopping transports or server.
        {
            let main_handle = Rc::clone(&main_handle);
            cx.on_window_closed(move |cx| {
                if cx.windows().is_empty() {
                    *main_handle.borrow_mut() = None;
                }
            })
            .detach();
        }

        // Ensure Cmd+Q or Tray Quit runs clean standby + GOT-004 disconnect teardown.
        {
            let runtime = Arc::clone(&runtime);
            cx.on_app_quit(move |_cx| {
                let rt = Arc::clone(&runtime);
                async move {
                    rt.graceful_shutdown();
                }
            })
            .detach();
        }

        let tray: Rc<RefCell<Option<TrayController>>> =
            Rc::new(RefCell::new(TrayController::new(&runtime.engine.snapshot()).ok()));

        // Poll tray menu actions + keep tray status synchronized on the main GPUI loop.
        let runtime_loop = Arc::clone(&runtime);
        let main_handle_loop = Rc::clone(&main_handle);
        let tray_loop = Rc::clone(&tray);

        cx.spawn(async move |cx| loop {
            Timer::after(Duration::from_millis(50)).await;
            let mut should_quit = false;

            let res = cx.update(|cx| {
                let snap = runtime_loop.engine.snapshot();
                let mut tray_ref = tray_loop.borrow_mut();
                if let Some(tray) = tray_ref.as_mut() {
                    tray.update_status(&snap);
                    while let Some(action) = tray.poll_action() {
                        match action {
                            TrayAction::ToggleWindow => {
                                if cx.windows().is_empty() {
                                    *main_handle_loop.borrow_mut() =
                                        open_main_window(Arc::clone(&runtime_loop), cx);
                                    cx.activate(true);
                                } else {
                                    let handle_opt = *main_handle_loop.borrow();
                                    if let Some(handle) = handle_opt {
                                        let _ = handle.update(cx, |_, window, _| {
                                            window.remove_window();
                                        });
                                    }
                                    *main_handle_loop.borrow_mut() = None;
                                }
                            }
                            TrayAction::RestoreStandby => {
                                let engine = Arc::clone(&runtime_loop.engine);
                                runtime_loop.tokio_rt.spawn(async move {
                                    let _ = engine.restore_standby().await;
                                });
                            }
                            TrayAction::ToggleTestMode => {
                                let next = !runtime_loop.engine.snapshot().test_mode;
                                runtime_loop.set_test_mode(next, None);
                            }
                            TrayAction::Quit => {
                                should_quit = true;
                            }
                        }
                    }
                }

                if should_quit {
                    cx.quit();
                }
            });

            if res.is_err() || should_quit {
                break;
            }
        })
        .detach();
    });
}
