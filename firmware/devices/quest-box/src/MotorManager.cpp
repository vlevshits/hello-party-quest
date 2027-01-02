#include "MotorManager.h"

MotorManager::MotorManager()
    : _stepper(AccelStepper::DRIVER, STEPPER_STEP_PIN, STEPPER_DIR_PIN),
      _isHoming(false),
      _isCalibrated(false),
      _isEnabled(false),
      _moveCompletedAtMs(0) {}

void MotorManager::init() {
    pinMode(STEPPER_ENABLE_PIN, OUTPUT);
    enable(false); // Keep disabled/cool initially

    pinMode(LIMIT_SWITCH_PIN, INPUT_PULLUP);

    _stepper.setMaxSpeed(MOTOR_MAX_SPEED);
    _stepper.setAcceleration(MOTOR_ACCELERATION);
    _stepper.setMinPulseWidth(10); // 10us pulse width for reliable stepping on 240MHz ESP32-S3
    _stepper.setPinsInverted(STEPPER_DIR_INVERTED, false, false);
    Serial.printf("[MotorManager] Driver pins: EN=GPIO%d, STEP=GPIO%d, DIR=GPIO%d (Inverted: %s)\n",
                  STEPPER_ENABLE_PIN, STEPPER_STEP_PIN, STEPPER_DIR_PIN,
                  STEPPER_DIR_INVERTED ? "YES" : "NO");
    Serial.printf("[MotorManager] Limit switch (GPIO%d): %s (raw level: %d)\n",
                  LIMIT_SWITCH_PIN,
                  isLimitSwitchPressed() ? "PRESSED (LOW)" : "OPEN/NOT PRESSED (HIGH)",
                  digitalRead(LIMIT_SWITCH_PIN));
}

void MotorManager::enable(bool state) {
    _isEnabled = state;
    if (state) {
        _moveCompletedAtMs = 0;
    }
    // Stepper drivers usually have Active-LOW Enable (LOW = ON, HIGH = OFF)
    digitalWrite(STEPPER_ENABLE_PIN, state ? LOW : HIGH);
    if (state) {
        delay(2); // Allow driver charge pump and coil current to establish before stepping
    }
}

void MotorManager::startHoming() {
    Serial.println(F("[MotorManager] Starting homing sequence to bottom limit switch..."));
    enable(true);
    _isCalibrated = false;
    _isHoming = true;
    _homingStartTime = millis();
    _moveCompletedAtMs = 0;
    // Cap homing speed to HOMING_SPEED (400 steps/s) so it doesn't overspeed to 1200
    _stepper.setMaxSpeed(fabs(HOMING_SPEED));
    _stepper.moveTo(-100000);
}

void MotorManager::processHoming() {
    if (!_isHoming) return;

    if (millis() - _homingStartTime >= HOMING_TIMEOUT_MS) {
        Serial.println(F("[MotorManager] WARNING: Homing timed out (2 minutes exceeded)! Emergency stop engaged."));
        stop();
        return;
    }

    if (isLimitSwitchPressed()) {
        Serial.println(F("[MotorManager] Bottom switch triggered! Zeroing position..."));
        _stepper.setCurrentPosition(0);
        _isCalibrated = true;
        _isHoming = false;

        // Restore normal max speed for operational moves
        _stepper.setMaxSpeed(MOTOR_MAX_SPEED);
        _stepper.moveTo(HOMING_BACKOFF_STEPS);
    } else {
        _stepper.run();
    }
}

void MotorManager::move(long steps) {
    enable(true);
    _stepper.move(steps);
    Serial.printf("[MotorManager] Moving relative steps: %ld (target: %ld)\n", steps, _stepper.targetPosition());
}

void MotorManager::moveTo(long absolutePos) {
    enable(true);
    _stepper.moveTo(absolutePos);
    Serial.printf("[MotorManager] Moving to absolute position: %ld\n", absolutePos);
}

void MotorManager::stop() {
    _isHoming = false;
    _stepper.stop();
    _stepper.setCurrentPosition(_stepper.currentPosition());
    enable(false);
    Serial.println(F("[MotorManager] Emergency stop triggered. Motor disabled."));
}

void MotorManager::update() {
    if (_isHoming) {
        processHoming();
    } else {
        if (_stepper.distanceToGo() != 0) {
            _moveCompletedAtMs = 0;
            // Safety endstop: if moving downwards and switch is pressed, halt immediately
            if (_stepper.speed() < 0 && isLimitSwitchPressed()) {
                Serial.println(F("[MotorManager] SAFETY: Bottom limit reached during downward movement! Stopping."));
                _stepper.stop();
                _stepper.setCurrentPosition(0);
                _isCalibrated = true;
                enable(false);
            } else {
                _stepper.run();
            }
        } else {
            // Target position reached: keep holding torque for settling delay before disabling to avoid snap/buzz
            if (_isEnabled) {
                if (_moveCompletedAtMs == 0) {
                    _moveCompletedAtMs = millis();
                } else if (millis() - _moveCompletedAtMs >= MOTOR_IDLE_HOLD_MS) {
                    enable(false);
                }
            }
        }
    }
}

bool MotorManager::isMoving() {
    return _isHoming || (_stepper.distanceToGo() != 0);
}

bool MotorManager::isHoming() const {
    return _isHoming;
}

bool MotorManager::isCalibrated() const {
    return _isCalibrated;
}

long MotorManager::getCurrentPosition() {
    return _stepper.currentPosition();
}

bool MotorManager::isLimitSwitchPressed() const {
    return digitalRead(LIMIT_SWITCH_PIN) == LOW;
}
