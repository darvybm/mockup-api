package com.darvybm.mockupapi.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Enables scheduled tasks, such as the inspector stream heartbeat. */
@Configuration
@EnableScheduling
public class SchedulingConfig {}
