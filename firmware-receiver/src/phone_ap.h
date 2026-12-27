#ifndef PHONE_AP_H
#define PHONE_AP_H

#include "main.h"

void startPhoneAp(const char *ssid, const char *password);
void stopPhoneAp();
void emitPhoneApStatus();
void setPhoneApLang(const char *lang);
bool isPhoneApActive();
void pollPhoneAp();

void notifyPhoneState(int devIdx, bool isJoined = false);
void notifyPhoneFlash(int devIdx, uint8_t r, uint8_t g, uint8_t b, uint16_t durMs, uint8_t repeats);
void notifyPhoneLockedFb(int devIdx);
void notifyPhoneErrFd(int wsFd, const char *code, const char *msg);
void kickPhoneSlot(int devIdx);

#endif // PHONE_AP_H
