use quest_driver_protocol::{ControllerInfo, ErrorCode};

/// Tracks the single Active Controller lease holder across concurrent WebSocket clients.
#[derive(Debug, Default)]
pub struct LeaseManager {
    active: Option<ControllerInfo>,
}

/// Outcome of a `claim_control` request.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ClaimOutcome {
    AlreadyHeld(ControllerInfo),
    Claimed(ControllerInfo),
    TakenOver {
        previous: ControllerInfo,
        current: ControllerInfo,
    },
}

impl LeaseManager {
    pub fn current(&self) -> Option<&ControllerInfo> {
        self.active.as_ref()
    }

    pub fn is_holder(&self, client_id: &str) -> bool {
        self.active
            .as_ref()
            .is_some_and(|ctrl| ctrl.client_id == client_id)
    }

    /// Explicit `claim_control` request (`force` revokes a competing holder).
    pub fn claim(
        &mut self,
        client_id: &str,
        client_name: &str,
        force: bool,
        now_ms: u64,
    ) -> Result<ClaimOutcome, (ErrorCode, String)> {
        if let Some(existing) = &self.active {
            if existing.client_id == client_id {
                return Ok(ClaimOutcome::AlreadyHeld(existing.clone()));
            }
            if !force {
                return Err((
                    ErrorCode::ControlHeldByAnother,
                    format!(
                        "Active controller lease is held by '{}' ({})",
                        existing.client_name, existing.client_id
                    ),
                ));
            }
            let previous = existing.clone();
            let current = ControllerInfo {
                client_id: client_id.to_string(),
                client_name: client_name.to_string(),
                claimed_at_ms: now_ms,
            };
            self.active = Some(current.clone());
            return Ok(ClaimOutcome::TakenOver { previous, current });
        }

        let current = ControllerInfo {
            client_id: client_id.to_string(),
            client_name: client_name.to_string(),
            claimed_at_ms: now_ms,
        };
        self.active = Some(current.clone());
        Ok(ClaimOutcome::Claimed(current))
    }

    /// Ensures `client_id` holds control for a hardware write command, auto-claiming when unclaimed.
    /// Returns `Some(ControllerInfo)` when an implicit auto-claim occurred.
    pub fn ensure_write_access(
        &mut self,
        client_id: &str,
        client_name: &str,
        now_ms: u64,
    ) -> Result<Option<ControllerInfo>, (ErrorCode, String)> {
        match &self.active {
            Some(existing) if existing.client_id == client_id => Ok(None),
            Some(existing) => Err((
                ErrorCode::ControlHeldByAnother,
                format!(
                    "Active controller lease is held by '{}' ({})",
                    existing.client_name, existing.client_id
                ),
            )),
            None => {
                let info = ControllerInfo {
                    client_id: client_id.to_string(),
                    client_name: client_name.to_string(),
                    claimed_at_ms: now_ms,
                };
                self.active = Some(info.clone());
                Ok(Some(info))
            }
        }
    }

    /// Explicit `release_control` (must be called by the current holder, or unclaimed is idempotent).
    pub fn release_by_client(&mut self, client_id: &str) -> Result<bool, (ErrorCode, String)> {
        match &self.active {
            Some(existing) if existing.client_id == client_id => {
                self.active = None;
                Ok(true)
            }
            Some(existing) => Err((
                ErrorCode::ControlHeldByAnother,
                format!(
                    "Active controller lease is held by '{}' ({})",
                    existing.client_name, existing.client_id
                ),
            )),
            None => Ok(false),
        }
    }

    /// Releases the lease unconditionally if `client_id` was the holder (disconnect cleanup).
    pub fn release_on_disconnect(&mut self, client_id: &str) -> bool {
        if self.is_holder(client_id) {
            self.active = None;
            true
        } else {
            false
        }
    }

    /// Operator UI force-release regardless of client ID.
    pub fn force_release(&mut self) -> Option<ControllerInfo> {
        self.active.take()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn enforces_lease_and_force_takeover() {
        let mut lease = LeaseManager::default();
        assert!(matches!(
            lease.claim("c1", "Quiz", false, 100).unwrap(),
            ClaimOutcome::Claimed(_)
        ));
        assert_eq!(
            lease.claim("c2", "Other", false, 200).unwrap_err().0,
            ErrorCode::ControlHeldByAnother
        );
        assert!(matches!(
            lease.claim("c2", "Other", true, 300).unwrap(),
            ClaimOutcome::TakenOver { .. }
        ));
        assert!(lease.is_holder("c2"));
        assert!(!lease.release_on_disconnect("c1"));
        assert!(lease.release_on_disconnect("c2"));
        assert!(lease.current().is_none());
    }
}
