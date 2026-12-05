package com.darvybm.mockupapi.engine;

import static org.assertj.core.api.Assertions.assertThat;

import com.darvybm.mockupapi.model.entity.EndpointResponse;
import com.darvybm.mockupapi.model.entity.ProjectSettings;
import java.time.Duration;
import java.util.random.RandomGenerator;
import org.junit.jupiter.api.Test;

class ChaosSimulatorTest {

  /** Random source that always returns the lowest value of a range. */
  private static final RandomGenerator LOWEST = () -> 0L;

  private final ProjectSettings settings = new ProjectSettings();

  private static EndpointResponse response(int min, int max, int failureRate) {
    EndpointResponse response = new EndpointResponse("OK", true, 200);
    response.setDelayMinMs(min);
    response.setDelayMaxMs(max);
    response.setFailureRate(failureRate);
    return response;
  }

  @Test
  void usesProjectDefaultWhenResponseHasNoDelay() {
    settings.setDefaultDelayMs(300);

    assertThat(new ChaosSimulator(LOWEST).delay(response(0, 0, 0), settings))
        .isEqualTo(Duration.ofMillis(300));
  }

  @Test
  void usesFixedDelayWhenMinEqualsMax() {
    assertThat(new ChaosSimulator(LOWEST).delay(response(250, 250, 0), settings))
        .isEqualTo(Duration.ofMillis(250));
  }

  @Test
  void delayStaysWithinRange() {
    ChaosSimulator simulator = new ChaosSimulator(RandomGenerator.getDefault());

    for (int i = 0; i < 200; i++) {
      assertThat(simulator.delay(response(100, 200, 0), settings).toMillis()).isBetween(100L, 200L);
    }
  }

  @Test
  void failureRateZeroNeverFailsAndHundredAlwaysFails() {
    ChaosSimulator simulator = new ChaosSimulator(RandomGenerator.getDefault());

    for (int i = 0; i < 200; i++) {
      assertThat(simulator.shouldFail(response(0, 0, 0))).isFalse();
      assertThat(simulator.shouldFail(response(0, 0, 100))).isTrue();
    }
  }

  @Test
  void failsWhenRandomValueIsBelowTheRate() {
    assertThat(new ChaosSimulator(LOWEST).shouldFail(response(0, 0, 1))).isTrue();
  }
}
