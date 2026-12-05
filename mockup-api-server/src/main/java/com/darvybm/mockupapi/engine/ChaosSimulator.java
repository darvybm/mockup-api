package com.darvybm.mockupapi.engine;

import com.darvybm.mockupapi.model.entity.EndpointResponse;
import com.darvybm.mockupapi.model.entity.ProjectSettings;
import java.time.Duration;
import java.util.random.RandomGenerator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Decides simulated latency and failures for a response. */
@Component
@RequiredArgsConstructor
public class ChaosSimulator {

  private final RandomGenerator random;

  /**
   * Random delay within the response range; when the response defines no delay, the project default
   * applies.
   */
  public Duration delay(EndpointResponse response, ProjectSettings settings) {
    int min = response.getDelayMinMs();
    int max = response.getDelayMaxMs();
    if (min == 0 && max == 0) {
      return Duration.ofMillis(settings.getDefaultDelayMs());
    }
    return Duration.ofMillis(min == max ? min : random.nextInt(min, max + 1));
  }

  /** Whether this call should fail, according to the response failure rate (0-100 %). */
  public boolean shouldFail(EndpointResponse response) {
    int rate = response.getFailureRate();
    return rate > 0 && random.nextInt(100) < rate;
  }
}
