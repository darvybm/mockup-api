package com.darvybm.mockupapi.engine;

import java.time.Clock;
import java.util.concurrent.ThreadLocalRandom;
import java.util.random.RandomGenerator;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Sources of time and randomness for the engine, replaceable in tests. */
@Configuration
public class EngineConfig {

  @Bean
  public RandomGenerator engineRandom() {
    return () -> ThreadLocalRandom.current().nextLong();
  }

  @Bean
  public Clock clock() {
    return Clock.systemUTC();
  }

  @Bean
  public Sleeper engineSleeper() {
    return Thread::sleep;
  }
}
