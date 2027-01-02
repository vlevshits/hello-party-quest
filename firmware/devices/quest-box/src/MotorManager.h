#pragma once
#include <Arduino.h>
#include <AccelStepper.h>
#include "config.h"

class MotorManager {
public:
    MotorManager();
    void init();
    void update();
    void startHoming();
    void move(long steps);
    void moveTo(long absolutePos);
    void stop();
    void enable(bool state);

    bool isMoving();
    bool isHoming() const;
    bool isCalibrated() const;
    long getCurrentPosition();
    bool isLimitSwitchPressed() const;

private:
    void processHoming();

    AccelStepper _stepper;
    bool _isHoming;
    bool _isCalibrated;
    bool _isEnabled;
    unsigned long _moveCompletedAtMs;
    unsigned long _homingStartTime;
};
