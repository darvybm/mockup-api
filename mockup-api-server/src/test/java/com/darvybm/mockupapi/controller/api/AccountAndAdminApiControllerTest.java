package com.darvybm.mockupapi.controller.api;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.darvybm.mockupapi.model.entity.User;
import com.darvybm.mockupapi.model.enums.UserRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class AccountAndAdminApiControllerTest extends ApiTestSupport {

  private User admin;
  private User ana;

  @BeforeEach
  void setUp() {
    admin = createUser("admin", UserRole.ADMIN);
    ana = createUser("ana", UserRole.USER);
  }

  @Test
  void returnsCurrentAccountWithoutPasswordHash() throws Exception {
    mockMvc
        .perform(get("/api/me").with(as(ana)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.username").value("ana"))
        .andExpect(jsonPath("$.passwordHash").doesNotExist());
  }

  @Test
  void changesOwnPasswordOnlyWithCurrentOne() throws Exception {
    mockMvc
        .perform(
            json(
                    put("/api/me/password"),
                    "{\"currentPassword\": \"Wrong123\", \"newPassword\": \"NewPass456\"}")
                .with(as(ana)))
        .andExpect(status().isUnprocessableContent());
    mockMvc
        .perform(
            json(
                    put("/api/me/password"),
                    "{\"currentPassword\": \"Secret123\", \"newPassword\": \"NewPass456\"}")
                .with(as(ana)))
        .andExpect(status().isNoContent());
  }

  @Test
  void rejectsWeakNewPassword() throws Exception {
    mockMvc
        .perform(
            json(
                    put("/api/me/password"),
                    "{\"currentPassword\": \"Secret123\", \"newPassword\": \"short\"}")
                .with(as(ana)))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors[0].field").value("newPassword"));
  }

  @Test
  void sessionOfDeletedUserIsUnauthorized() throws Exception {
    User ghost = createUser("ghost", UserRole.USER);
    userRepository.delete(ghost);
    userRepository.flush();

    mockMvc.perform(get("/api/me").with(as(ghost))).andExpect(status().isUnauthorized());
  }

  @Test
  void adminRoutesAreForbiddenForUsers() throws Exception {
    mockMvc.perform(get("/api/admin/users").with(as(ana))).andExpect(status().isForbidden());
  }

  @Test
  void adminSearchesAndCreatesUsers() throws Exception {
    mockMvc
        .perform(get("/api/admin/users").param("q", "ANA").with(as(admin)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalElements").value(1));
    mockMvc
        .perform(
            json(
                    post("/api/admin/users"),
                    """
                    {"name": "Luis", "username": "luis", "email": "luis@example.com",
                     "password": "Secret123", "role": "USER"}
                    """)
                .with(as(admin)))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.username").value("luis"));
    mockMvc
        .perform(
            json(
                    post("/api/admin/users"),
                    """
                    {"name": "Dup", "username": "LUIS", "email": "dup@example.com",
                     "password": "Secret123", "role": "USER"}
                    """)
                .with(as(admin)))
        .andExpect(status().isConflict());
  }

  @Test
  void protectsAdminsOwnAccessAndAccount() throws Exception {
    mockMvc
        .perform(
            json(
                    put("/api/admin/users/" + admin.getId()),
                    "{\"name\": \"Admin\", \"email\": \"admin@example.com\", \"role\": \"USER\", \"enabled\": true}")
                .with(as(admin)))
        .andExpect(status().isUnprocessableContent());
    mockMvc
        .perform(delete("/api/admin/users/" + admin.getId()).with(as(admin)))
        .andExpect(status().isUnprocessableContent());
  }

  @Test
  void adminResetsPasswordAndDeletesUsers() throws Exception {
    mockMvc
        .perform(
            json(
                    put("/api/admin/users/" + ana.getId() + "/password"),
                    "{\"newPassword\": \"Reset789x\"}")
                .with(as(admin)))
        .andExpect(status().isNoContent());
    mockMvc
        .perform(delete("/api/admin/users/" + ana.getId()).with(as(admin)))
        .andExpect(status().isNoContent());
  }

  @Test
  void rejectsSortingUsersByHiddenFields() throws Exception {
    mockMvc
        .perform(get("/api/admin/users").param("sort", "passwordHash").with(as(admin)))
        .andExpect(status().isBadRequest());
  }
}
