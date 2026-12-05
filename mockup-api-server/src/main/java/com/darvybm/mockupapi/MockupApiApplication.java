package com.darvybm.mockupapi;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class MockupApiApplication {

  public static void main(String[] args) {
    SpringApplication.run(MockupApiApplication.class, args);
  }
}
