const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "";

async function requestJson(path, options = {}) {
  let response;

  try {
    console.log(`[api] ${options.method || "GET"} ${path}`, options.body ? JSON.parse(options.body) : "");
    response = await fetch(`${API_BASE_URL}${path}`, {
      headers: {
        "Content-Type": "application/json",
        ...options.headers
      },
      ...options
    });
  } catch (error) {
    console.error(`[api] Network error for ${path}`, error);
    throw new Error("Unable to connect to backend. Please start the server and try again.");
  }

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    console.error(`[api] Request failed for ${path}`, payload);
    throw new Error(payload.message || "Unable to complete this action. Please try again.");
  }

  console.log(`[api] Success ${path}`, payload.data);
  return payload.data;
}

export async function getTickets() {
  return requestJson("/api/tickets");
}

export async function getEvents() {
  return requestJson("/api/events");
}

export async function createEvent(event) {
  return requestJson("/api/events", {
    method: "POST",
    body: JSON.stringify(event)
  });
}

export async function updateEvent(id, event) {
  return requestJson(`/api/events/${id}`, {
    method: "PUT",
    body: JSON.stringify(event)
  });
}

export async function updateEventStatus(id, status) {
  return requestJson(`/api/events/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status })
  });
}

export async function deleteEvent(id) {
  return requestJson(`/api/events/${id}`, {
    method: "DELETE"
  });
}

export async function createTicket(ticket) {
  return requestJson("/api/tickets", {
    method: "POST",
    body: JSON.stringify(ticket)
  });
}

export async function updateTicketStatus(id, status, paymentStatus) {
  return requestJson(`/api/tickets/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status, paymentStatus })
  });
}

export async function getMyTickets({ studentId, studentEmail }) {
  const params = new URLSearchParams();

  if (studentId) {
    params.set("studentId", studentId);
  }

  if (studentEmail) {
    params.set("studentEmail", studentEmail);
  }

  return requestJson(`/api/my-tickets?${params.toString()}`);
}

export async function getAttendance() {
  return requestJson("/api/attendance");
}

export async function updateAttendanceStatus(ticketId, attendanceStatus) {
  return requestJson(`/api/attendance/${ticketId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ attendanceStatus })
  });
}

export async function getAdminStats() {
  return requestJson("/api/admin/stats");
}

export async function signIn(credentials) {
  return requestJson("/api/auth/signin", {
    method: "POST",
    body: JSON.stringify(credentials)
  });
}

export async function signUp(account) {
  return requestJson("/api/auth/signup", {
    method: "POST",
    body: JSON.stringify(account)
  });
}

export async function getRegisteredUsers() {
  return requestJson("/api/auth/users");
}
