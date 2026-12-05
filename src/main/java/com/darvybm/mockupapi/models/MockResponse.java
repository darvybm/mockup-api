package com.darvybm.mockupapi.models;

import jakarta.persistence.*;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@AllArgsConstructor
@NoArgsConstructor
@Entity
@Table(name = "mocks_response")
public class MockResponse {

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  private UUID id;

  private String ruleTrigger;
  private Integer statusCode;

  @Column(length = 60000)
  private String body;
}
