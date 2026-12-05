package com.darvybm.mockupapi.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.data.jpa.repository.config.EnableJpaAuditing;

/** Populates {@code createdAt} and {@code updatedAt} on every entity. */
@Configuration
@EnableJpaAuditing
public class JpaAuditingConfig {}
