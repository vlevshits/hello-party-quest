#import <UIKit/UIKit.h>
#import <objc/runtime.h>
#include "bindings/bindings.h"

namespace {

using SetDelegateIMP = void (*)(id, SEL, id<UIApplicationDelegate>);
using ConfigForSceneIMP = UISceneConfiguration *(*)(
    id,
    SEL,
    UIApplication *,
    UISceneSession *,
    UISceneConnectionOptions *
);

static SetDelegateIMP gOriginalSetDelegate = nullptr;
static ConfigForSceneIMP gOriginalConfigForScene = nullptr;

static BOOL QuestHubIsExternalDisplayRole(UISceneSessionRole role) {
    if (role == nil) {
        return NO;
    }
    if ([role isEqualToString:UIWindowSceneSessionRoleExternalDisplayNonInteractive]) {
        return YES;
    }
    // Fallback for legacy external display / older AirPlay receiver session role identifier
    if ([role isEqualToString:@"UIWindowSceneSessionRoleExternalDisplay"]) {
        return YES;
    }
    return NO;
}

static UISceneConfiguration *QuestHubConfigurationForConnectingSceneSession(
    id self,
    SEL _cmd,
    UIApplication *application,
    UISceneSession *connectingSceneSession,
    UISceneConnectionOptions *options
) {
    UISceneSessionRole role = connectingSceneSession.role;
    if (QuestHubIsExternalDisplayRole(role)) {
        UISceneConfiguration *cfg = [[UISceneConfiguration alloc]
            initWithName:@"External Display Configuration"
             sessionRole:role];
        Class extDelegateClass = NSClassFromString(@"ExternalDisplaySceneDelegate");
        if (extDelegateClass != Nil) {
            cfg.delegateClass = extDelegateClass;
        }
        return cfg;
    }

    if (gOriginalConfigForScene != nullptr) {
        return gOriginalConfigForScene(self, _cmd, application, connectingSceneSession, options);
    }

    UISceneConfiguration *fallbackCfg = [[UISceneConfiguration alloc]
        initWithName:@"Default Configuration"
         sessionRole:role];
    Class taoDelegateClass = NSClassFromString(@"TaoSceneDelegate");
    if (taoDelegateClass != Nil) {
        fallbackCfg.delegateClass = taoDelegateClass;
    }
    return fallbackCfg;
}

static void QuestHubInstallSceneRoutingOnDelegate(id<UIApplicationDelegate> delegate) {
    if (delegate == nil) {
        return;
    }
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        Class delegateCls = object_getClass(delegate);
        if (delegateCls == Nil) {
            return;
        }
        SEL configSel = @selector(application:configurationForConnectingSceneSession:options:);
        Method existingMethod = class_getInstanceMethod(delegateCls, configSel);
        const char *types = existingMethod != nullptr
            ? method_getTypeEncoding(existingMethod)
            : "@@:@@@";

        IMP prevImp = class_replaceMethod(
            delegateCls,
            configSel,
            reinterpret_cast<IMP>(QuestHubConfigurationForConnectingSceneSession),
            types
        );
        if (prevImp != nullptr) {
            gOriginalConfigForScene = reinterpret_cast<ConfigForSceneIMP>(prevImp);
        } else if (existingMethod != nullptr) {
            gOriginalConfigForScene = reinterpret_cast<ConfigForSceneIMP>(
                method_getImplementation(existingMethod)
            );
        }
    });
}

static void QuestHubSetDelegate(id self, SEL _cmd, id<UIApplicationDelegate> delegate) {
    // Swizzle scene configuration routing BEFORE calling original setDelegate:
    // so UIKit caches respondsToSelector: accurately on the delegate instance.
    QuestHubInstallSceneRoutingOnDelegate(delegate);
    if (gOriginalSetDelegate != nullptr) {
        gOriginalSetDelegate(self, _cmd, delegate);
    }
}

static void QuestHubInstallAppDelegateHook() {
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        Class appCls = [UIApplication class];
        SEL setDelegateSel = @selector(setDelegate:);
        Method origMethod = class_getInstanceMethod(appCls, setDelegateSel);
        if (origMethod != nullptr) {
            IMP origImp = method_getImplementation(origMethod);
            IMP prevImp = class_replaceMethod(
                appCls,
                setDelegateSel,
                reinterpret_cast<IMP>(QuestHubSetDelegate),
                method_getTypeEncoding(origMethod)
            );
            gOriginalSetDelegate = reinterpret_cast<SetDelegateIMP>(
                prevImp != nullptr ? prevImp : origImp
            );
        }
    });
}

} // namespace

int main(int argc, char * argv[]) {
    (void)argc;
    (void)argv;
    @autoreleasepool {
        QuestHubInstallAppDelegateHook();
        ffi::start_app();
    }
    return 0;
}
