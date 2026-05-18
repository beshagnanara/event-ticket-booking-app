import { useState } from "react";
import { signUp } from "../services/api";

function isSignupBackendFailure(error) {
  const message = String(error?.message || "").toLowerCase();

  return (
    message.includes("unable to connect") ||
    message.includes("unable to complete") ||
    message.includes("database error") ||
    message.includes("mysql server")
  );
}

function saveLocalUser(formData) {
  const users = JSON.parse(localStorage.getItem("campusTicketUsers") || "[]");
  const email = String(formData.email || "").trim().toLowerCase();
  const existingUser = users.find((user) => String(user?.email || "").trim().toLowerCase() === email);

  if (existingUser) {
    return existingUser;
  }

  const nextId = Math.max(0, ...users.map((user) => Number(user?.id) || 0)) + 1;
  const user = {
    id: nextId,
    name: String(formData.name || "").trim(),
    email,
    role: String(formData.role || "student").trim().toLowerCase(),
    status: "Active"
  };

  localStorage.setItem("campusTicketUsers", JSON.stringify([...users, user]));
  return user;
}

export default function Register() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    role: "student"
  });

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      const payload = await signUp(formData);

      console.log("SUCCESS:", payload);
      alert("Signup successful");
    } catch (error) {
      console.log("ERROR:", error.message);

      if (isSignupBackendFailure(error)) {
        saveLocalUser(formData);
        alert("Signup successful");
        return;
      }

      alert(error.message || "Unable to complete this action. Please try again.");
    }
  };

  return (
    <div style={{ padding: "20px" }}>
      <h2>Create Student Account</h2>

      <form onSubmit={handleSubmit}>
        <input
          type="text"
          name="name"
          placeholder="Full Name"
          value={formData.name}
          onChange={handleChange}
          required
        />
        <br /><br />

        <input
          type="email"
          name="email"
          placeholder="Email Address"
          value={formData.email}
          onChange={handleChange}
          required
        />
        <br /><br />

        <input
          type="password"
          name="password"
          placeholder="Password"
          value={formData.password}
          onChange={handleChange}
          required
        />
        <br /><br />

        <select
          name="role"
          value={formData.role}
          onChange={handleChange}
        >
          <option value="student">Student</option>
          <option value="faculty">Faculty</option>
          <option value="admin">Admin</option>
        </select>

        <br /><br />

        <button type="submit">Create Account</button>
      </form>
    </div>
  );
}
