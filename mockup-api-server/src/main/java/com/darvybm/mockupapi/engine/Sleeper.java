package com.darvybm.mockupapi.engine;

import java.time.Duration;

/** Pauses the current thread; abstracted so tests can run without real delays. */
@FunctionalInterface
public interface Sleeper {

  void sleep(Duration duration) throws InterruptedException;
}
