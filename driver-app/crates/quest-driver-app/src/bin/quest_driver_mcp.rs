use quest_driver_app::mcp_proxy::{parse_port_arg, run_stdio_proxy_blocking};

fn main() {
    let port_override = parse_port_arg(std::env::args().skip(1));
    std::process::exit(run_stdio_proxy_blocking(port_override));
}
