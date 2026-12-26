use std::net::{IpAddr, Ipv4Addr, UdpSocket};

/// Discovered local IPv4 network address suitable for LAN/hotspot phone pairing.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LanAddress {
    pub name: String,
    pub ip: Ipv4Addr,
    pub is_primary: bool,
}

fn probe_primary_ipv4() -> Option<Ipv4Addr> {
    const TARGETS: [&str; 3] = ["8.8.8.8:80", "192.168.0.1:80", "10.0.0.1:80"];
    for target in TARGETS {
        let Ok(sock) = UdpSocket::bind("0.0.0.0:0") else {
            continue;
        };
        if sock.connect(target).is_err() {
            continue;
        }
        if let Ok(addr) = sock.local_addr() {
            if let IpAddr::V4(ip) = addr.ip() {
                if !ip.is_loopback() && !ip.is_unspecified() && !ip.is_link_local() {
                    return Some(ip);
                }
            }
        }
    }
    None
}

/// Enumerates all non-loopback, non-link-local IPv4 interface addresses, placing
/// the primary outbound interface first.
pub fn discover_lan_ipv4_addresses() -> Vec<LanAddress> {
    let primary_ip = probe_primary_ipv4();
    let mut out = Vec::new();

    if let Ok(ifaces) = if_addrs::get_if_addrs() {
        for iface in ifaces {
            if let IpAddr::V4(ip) = iface.addr.ip() {
                if ip.is_loopback() || ip.is_unspecified() || ip.is_link_local() {
                    continue;
                }
                if out.iter().any(|existing: &LanAddress| existing.ip == ip) {
                    continue;
                }
                out.push(LanAddress {
                    name: iface.name,
                    ip,
                    is_primary: Some(ip) == primary_ip,
                });
            }
        }
    }

    if let Some(ip) = primary_ip {
        if !out.iter().any(|existing| existing.ip == ip) {
            out.push(LanAddress {
                name: "default".to_string(),
                ip,
                is_primary: true,
            });
        }
    }

    out.sort_by(|a, b| {
        b.is_primary
            .cmp(&a.is_primary)
            .then_with(|| a.name.cmp(&b.name))
            .then_with(|| a.ip.cmp(&b.ip))
    });
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn filters_loopback_and_link_local() {
        let addrs = discover_lan_ipv4_addresses();
        for addr in addrs {
            assert!(!addr.ip.is_loopback());
            assert!(!addr.ip.is_link_local());
            assert!(!addr.ip.is_unspecified());
        }
    }
}
