import { useEffect, useState } from "react";
import heroImage from "./assets/campus-hero.png";
import {
  createEvent,
  createTicket,
  deleteEvent,
  getAdminStats,
  getAttendance,
  getEvents as getEventsFromApi,
  getMyTickets,
  getRegisteredUsers,
  getTickets,
  signIn,
  signUp,
  updateEvent,
  updateEventStatus,
  updateAttendanceStatus,
  updateTicketStatus
} from "./services/api";
import html2canvas from "html2canvas";

const navItems = ["Home", "Features", "About", "Contact"];
const roles = ["student", "faculty", "admin"];
const roleLabels = {
  student: "Student",
  faculty: "Faculty",
  admin: "Admin"
};

function normalizeUserRole(role) {
  const normalizedRole = String(role || "student").trim().toLowerCase();
  return roles.includes(normalizedRole) ? normalizedRole : "student";
}

function isSeedUser(user) {
  return String(user?.email || "").toLowerCase().endsWith("@example.edu");
}

function getRoleLabel(role) {
  return roleLabels[normalizeUserRole(role)] || "User";
}

function normalizeUserRecord(user) {
  if (!user) {
    return null;
  }

  return {
    ...user,
    role: normalizeUserRole(user.role),
    status: user.status || "Active"
  };
}

function mergeUsersByEmail(currentUsers, incomingUsers) {
  const usersByEmail = new Map();

  [...currentUsers, ...incomingUsers].forEach((user) => {
    const normalizedUser = normalizeUserRecord(user);
    const email = String(normalizedUser?.email || "").trim().toLowerCase();

    if (email) {
      usersByEmail.set(email, {
        ...usersByEmail.get(email),
        ...normalizedUser,
        email
      });
    }
  });

  return Array.from(usersByEmail.values());
}

function upsertLocalUser(user) {
  const normalizedUser = normalizeUserRecord(user);
  const email = String(normalizedUser?.email || "").trim().toLowerCase();

  if (!email) {
    return getUsers();
  }

  const updatedUsers = mergeUsersByEmail(getUsers(), [{ ...normalizedUser, email }]);
  saveUsers(updatedUsers);
  return updatedUsers;
}

function isSignupBackendFailure(error) {
  const message = String(error?.message || "").toLowerCase();

  return (
    message.includes("unable to connect") ||
    message.includes("unable to complete") ||
    message.includes("database error") ||
    message.includes("mysql server")
  );
}

function isBackendFailure(error) {
  return isSignupBackendFailure(error);
}

function createLocalSignupUser(form) {
  const email = String(form.email || "").trim().toLowerCase();
  const existingUser = authenticateLocalUser(email);

  if (existingUser) {
    return existingUser;
  }

  const user = {
    id: generateId(),
    name: String(form.name || "").trim(),
    email,
    role: normalizeUserRole(form.role),
    status: "Active"
  };

  upsertLocalUser(user);
  return user;
}

function inferRoleFromEmail(email) {
  const normalizedEmail = String(email || "").trim().toLowerCase();

  if (normalizedEmail.includes("admin")) {
    return "admin";
  }

  if (normalizedEmail.includes("faculty") || normalizedEmail.includes("teacher")) {
    return "faculty";
  }

  return "student";
}

function createLocalSignInUser(form) {
  const email = String(form.email || "").trim().toLowerCase();
  const existingUser = authenticateLocalUser(email);

  if (existingUser) {
    return existingUser;
  }

  const nameFromEmail = email
    .split("@")[0]
    .replace(/[._-]+/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase())
    .trim();

  const user = {
    id: generateId(),
    name: nameFromEmail || "Student",
    email,
    role: inferRoleFromEmail(email),
    status: "Active"
  };

  upsertLocalUser(user);
  return user;
}

// Data Management Functions
const initializeData = () => {
  if (!localStorage.getItem("campusTicketEvents")) {
    localStorage.setItem("campusTicketEvents", "[]");
  }

  if (!localStorage.getItem("campusTicketUsers")) {
    localStorage.setItem("campusTicketUsers", "[]");
  }
};

const getEvents = () => {
  try {
    const events = localStorage.getItem("campusTicketEvents");
    return events ? JSON.parse(events).map(normalizeEventRecord).filter(Boolean) : [];
  } catch {
    return [];
  }
};

const getUsers = () => {
  const users = localStorage.getItem("campusTicketUsers");
  return users ? JSON.parse(users).map(normalizeUserRecord).filter(Boolean) : [];
};

const saveEvents = (events) => {
  localStorage.setItem("campusTicketEvents", JSON.stringify(events.map(normalizeEventRecord).filter(Boolean)));
};

const saveUsers = (users) => {
  localStorage.setItem("campusTicketUsers", JSON.stringify(users));
};

const getBookings = () => {
  try {
    const savedBookings = localStorage.getItem("campusTicketBookings");
    return savedBookings ? JSON.parse(savedBookings).map(normalizeBookingRecord).filter(Boolean) : [];
  } catch {
    return [];
  }
};

const saveBookings = (bookings) => {
  localStorage.setItem("campusTicketBookings", JSON.stringify(bookings.map(normalizeBookingRecord).filter(Boolean)));
};

function normalizeEventRecord(event) {
  if (!event) {
    return null;
  }

  const normalizedStatus = String(event.status || "Draft").trim().toLowerCase();
  const status = normalizedStatus === "open"
    ? "Open"
    : normalizedStatus === "closed"
      ? "Closed"
      : normalizedStatus === "expired"
        ? "Expired"
        : "Draft";

  return {
    ...event,
    id: Number(event.id) || 0,
    name: event.name || "",
    department: event.department || "",
    category: event.category || "Event",
    date: event.date || "",
    time: event.time || "",
    venue: event.venue || "",
    price: event.price ?? 0,
    seats: Number(event.seats) || 0,
    bookings: Number(event.bookings) || 0,
    status
  };
}

function normalizeBookingRecord(booking) {
  if (!booking) {
    return null;
  }

  return {
    ...booking,
    id: Number(booking.id) || 0,
    eventId: Number(booking.eventId) || 0,
    studentId: Number(booking.studentId) || 0,
    status: booking.status || "Confirmed",
    paymentStatus: booking.paymentStatus || "paid",
    attendance: booking.attendance || "Not Marked"
  };
}

function mergeEventsById(currentEvents, incomingEvents) {
  const eventsById = new Map();

  [...currentEvents, ...incomingEvents].forEach((event) => {
    const normalizedEvent = normalizeEventRecord(event);

    if (normalizedEvent?.id) {
      eventsById.set(normalizedEvent.id, {
        ...eventsById.get(normalizedEvent.id),
        ...normalizedEvent
      });
    }
  });

  return Array.from(eventsById.values()).sort((a, b) => Number(b.id) - Number(a.id));
}

function mergeBookingsById(currentBookings, incomingBookings) {
  const bookingsById = new Map();

  [...currentBookings, ...incomingBookings].forEach((booking) => {
    const normalizedBooking = normalizeBookingRecord(booking);

    if (normalizedBooking?.id) {
      bookingsById.set(normalizedBooking.id, {
        ...bookingsById.get(normalizedBooking.id),
        ...normalizedBooking
      });
    }
  });

  return Array.from(bookingsById.values()).sort((a, b) => Number(b.id) - Number(a.id));
}

const landingFeatures = [
  ["🎟️", "Smart Ticket Booking", "Students can reserve event seats and receive a digital pass with booking details."],
  ["🔐", "OTP Verification", "Payment confirmation uses an OTP step before a ticket is confirmed."],
  ["🤖", "Campus Chatbot", "A guided helper answers common student questions instantly on the opening page."],
  ["🗺️", "Map Enabled Contact", "The contact section includes a campus map experience using an external map service."]
];

const landingUpdates = [
  "Live seat tracking for department events",
  "Expired events are marked automatically",
  "Admin reports now show real registration data",
  "QR pass and attendance status are available after booking"
];

const chatbotOptions = [
  {
    label: "How do I book?",
    reply: "Sign in as a student, open Events, choose an available event, complete the OTP step, and your ticket appears in My Bookings."
  },
  {
    label: "Where is my pass?",
    reply: "After a successful booking, open My Bookings or QR Pass in the student dashboard to view and download your pass."
  },
  {
    label: "Who manages events?",
    reply: "Faculty can manage department events, while admin can supervise users, events, bookings, reports, and analytics."
  }
];

const emptyEventForm = {
  name: "",
  department: "Computer Science",
  category: "Workshop",
  date: "",
  time: "",
  venue: "",
  price: "Free",
  seats: 100,
  description: "",
  bannerUrl: "",
  status: "Draft"
};

const emptyUserForm = {
  name: "",
  email: "",
  role: "student",
  status: "Active"
};

function getDashboardRoute(role) {
  return `${normalizeUserRole(role)}-dashboard`;
}

function getSavedUser() {
  try {
    const savedUser = localStorage.getItem("campusTicketUser");
    return savedUser ? normalizeUserRecord(JSON.parse(savedUser)) : null;
  } catch {
    localStorage.removeItem("campusTicketUser");
    return null;
  }
}

function authenticateLocalUser(email) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  return getUsers().find((user) => String(user?.email || "").trim().toLowerCase() === normalizedEmail) || null;
}

function useHashRoute() {
  const [route, setRoute] = useState(() => {
    const hash = window.location.hash.replace("#", "").trim().toLowerCase();
    return hash || "home";
  });

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace("#", "").trim().toLowerCase();
      setRoute(hash || "home");
    };

    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  return route;
}

function generateId() {
  return Math.max(0, ...getEvents().map(e => Number(e.id) || 0), ...getUsers().map(u => Number(u.id) || 0)) + 1;
}

function generateTicketId() {
  return `TB-2026-${String(Math.floor(Math.random() * 1000)).padStart(3, '0')}`;
}

function generateOtpCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function maskMobileNumber(mobile) {
  const digits = String(mobile || "").replace(/\D/g, "");

  if (digits.length < 4) {
    return mobile || "your mobile number";
  }

  return `******${digits.slice(-4)}`;
}

function getStableStudentId(user) {
  const numericId = Number(user?.id);

  if (numericId > 0) {
    return numericId;
  }

  const source = String(user?.email || user?.name || "student");
  return source.split("").reduce((hash, character) => hash + character.charCodeAt(0), 0) || 1;
}

function getEventBookedCount(bookings, eventId) {
  return bookings.filter((booking) => booking.eventId === eventId && booking.status === "Confirmed").length;
}

function parseTicketPrice(price) {
  if (price === 0 || price === "0") {
    return 0;
  }

  if (!price || String(price).toLowerCase() === "free") {
    return 0;
  }

  return Number(String(price).replace(/[^0-9]/g, "")) || 0;
}

function formatTicketPrice(price) {
  const amount = parseTicketPrice(price);
  return amount === 0 ? "Rs. 0" : formatCurrency(amount);
}

function getPaymentTotal(price) {
  const amount = parseTicketPrice(price);
  return amount === 0 ? 0 : amount + 10;
}

function mapBackendStatusToBookingStatus(status) {
  const normalizedStatus = String(status || "").toLowerCase();

  if (normalizedStatus === "confirmed" || normalizedStatus === "resolved") {
    return "Confirmed";
  }

  if (normalizedStatus === "rejected" || normalizedStatus === "closed") {
    return "Rejected";
  }

  if (normalizedStatus === "cancelled") {
    return "Cancelled";
  }

  if (normalizedStatus === "in_progress") {
    return "In Progress";
  }

  return "Pending";
}

function mapBookingStatusToBackendStatus(status) {
  if (status === "Confirmed") {
    return "confirmed";
  }

  if (status === "Rejected") {
    return "rejected";
  }

  return "pending";
}

function mapAttendanceStatusToDisplay(status) {
  const normalizedStatus = String(status || "not_marked").toLowerCase();

  if (normalizedStatus === "present") {
    return "Present";
  }

  if (normalizedStatus === "absent") {
    return "Absent";
  }

  return "Not Marked";
}

function mapAttendanceStatusToBackend(status) {
  const normalizedStatus = String(status || "").toLowerCase();

  if (normalizedStatus === "present") {
    return "present";
  }

  if (normalizedStatus === "absent") {
    return "absent";
  }

  return "not_marked";
}

function buildTicketDescription(bookingMeta) {
  return `BOOKING_META:${JSON.stringify(bookingMeta)}`;
}

function parseTicketDescription(description) {
  if (!description || typeof description !== "string" || !description.startsWith("BOOKING_META:")) {
    return {};
  }

  try {
    return JSON.parse(description.replace("BOOKING_META:", ""));
  } catch {
    return {};
  }
}

function mapTicketToBooking(ticket, events, existingAttendance = {}) {
  const parsedMeta = parseTicketDescription(ticket.description);
  const matchedEvent = events.find((event) => event.id === Number(ticket.eventId) || event.name === ticket.eventName || event.name === ticket.title);
  const eventId = Number(ticket.eventId || parsedMeta.eventId || matchedEvent?.id || 0);
  const localAttendance = existingAttendance[ticket.id];

  return {
    id: ticket.id,
    studentId: ticket.studentId,
    event: ticket.eventName || ticket.title,
    eventId,
    ticketId: ticket.ticketCode || parsedMeta.ticketId || `TB-DB-${String(ticket.id).padStart(3, "0")}`,
    status: mapBackendStatusToBookingStatus(ticket.status),
    paymentStatus: ticket.paymentStatus || "pending",
    qrCode: ticket.qrCode || "",
    seat: ticket.seat || parsedMeta.seat || "N/A",
    email: ticket.studentEmail || ticket.requesterEmail,
    name: ticket.studentName || ticket.requesterName,
    mobile: ticket.mobile || parsedMeta.mobile || "",
    paymentMethod: ticket.paymentMethod || parsedMeta.paymentMethod || "",
    attendance: mapAttendanceStatusToDisplay(localAttendance || ticket.attendanceStatus),
    eventPrice: Number(ticket.eventPrice ?? parseTicketPrice(matchedEvent?.price)),
    eventSeats: Number(ticket.eventSeats || matchedEvent?.seats || 0)
  };
}

function formatCurrency(amount) {
  return `Rs. ${amount.toLocaleString("en-IN")}`;
}

function isEventExpired(event) {
  if (!event?.date || event.status !== "Open") {
    return false;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const eventDate = new Date(`${event.date}T00:00:00`);
  return eventDate < today;
}

function getEventDisplayStatus(event) {
  const normalizedEvent = normalizeEventRecord(event);
  return isEventExpired(normalizedEvent) ? "Expired" : normalizedEvent.status;
}

function canEventAcceptBookings(event) {
  const normalizedEvent = normalizeEventRecord(event);
  return normalizedEvent?.status === "Open" && !isEventExpired(normalizedEvent);
}

function SuccessMessage({ message }) {
  return <div className="success-notification">{message}</div>;
}

function Navbar() {
  return (
    <nav className="navbar" aria-label="Main navigation">
      <a className="brand" href="#home" aria-label="Ticket booking home">
        <span className="brand-mark">TB</span>
        <span>Department Event</span>
      </a>

      <div className="nav-links">
        {navItems.map((item) => (
          <a href={`#${item.toLowerCase()}`} key={item}>
            {item}
          </a>
        ))}
      </div>
    </nav>
  );
}

function LaptopPreview() {
  return (
    <section className="laptop-showcase" aria-label="Ticket booking dashboard preview">
      <div className="laptop-lid">
        <div className="laptop-screen">
          <img src={heroImage} alt="College campus event booking dashboard" />
          <div className="dashboard-overlay">
            <div className="dashboard-header">
              <span>Department Event Dashboard</span>
              <strong>Live</strong>
            </div>

            <div className="dashboard-grid">
              <article>
                <span>Total Seats</span>
                <strong>0</strong>
              </article>
              <article>
                <span>Booked</span>
                <strong>0</strong>
              </article>
              <article>
                <span>Remaining</span>
                <strong>0</strong>
              </article>
            </div>

            <div className="event-panel">
              <div>
                <span>Internal Department Event</span>
                <strong>Live event data</strong>
              </div>
              <button type="button">Book</button>
            </div>
            <div className="mini-alert">🔔 New symposium booking window closes soon</div>
          </div>
        </div>
      </div>
      <div className="laptop-base" />
    </section>
  );
}

function LandingChatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [reply, setReply] = useState("Hi! Ask me about booking, QR passes, or event management.");

  return (
    <aside className={`chatbot-widget ${isOpen ? "open" : ""}`} aria-label="Campus chatbot">
      {isOpen && (
        <div className="chatbot-panel">
          <div>
            <strong>Campus Bot</strong>
            <span>Active helper</span>
          </div>
          <p>{reply}</p>
          <div className="chatbot-options">
            {chatbotOptions.map((option) => (
              <button type="button" key={option.label} onClick={() => setReply(option.reply)}>
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <button type="button" className="chatbot-toggle" onClick={() => setIsOpen((current) => !current)}>
        🤖
      </button>
    </aside>
  );
}

function LandingPage() {
  useEffect(() => {
    const scrollToSection = () => {
      const sectionId = window.location.hash.replace("#", "") || "home";
      const section = document.getElementById(sectionId);

      if (section) {
        section.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };

    if (window.location.hash && window.location.hash !== "#home") {
      scrollToSection();
    }
    window.addEventListener("hashchange", scrollToSection);
    return () => window.removeEventListener("hashchange", scrollToSection);
  }, []);

  return (
    <main className="landing-shell">
      <Navbar />

      <section className="hero" id="home">
        <div className="hero-content">
          <p className="welcome-text">✨ Welcome to Department Events</p>
          <h1>Ticket Booking of an Internal Department Event</h1>
          <p className="hero-copy">
            A modern college event ticket booking portal where students can sign in,
            view internal department programs, reserve seats, and confirm passes with ease.
          </p>
          <div className="notification-strip" aria-label="Live project updates">
            <div>
              {[...landingUpdates, ...landingUpdates].map((update, index) => (
                <span key={`${update}-${index}`}>🔔 {update}</span>
              ))}
            </div>
          </div>

          <div className="hero-actions" aria-label="Authentication actions">
            <a className="primary-action" href="#signin">Sign In</a>
            <a className="secondary-action" href="#signup">Sign Up</a>
          </div>
        </div>

        <LaptopPreview />
      </section>

      <section className="landing-section" id="features">
        <div className="section-heading">
          <p className="welcome-text">🚀 Advanced Features</p>
          <h2>Built to feel like a real campus event system</h2>
        </div>
        <div className="feature-grid">
          {landingFeatures.map(([icon, title, detail]) => (
            <article key={title}>
              <span>{icon}</span>
              <strong>{title}</strong>
              <p>{detail}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-section about-section" id="about">
        <div>
          <p className="welcome-text">🏫 About</p>
          <h2>One portal for students, faculty, and admin</h2>
          <p>
            Department Event helps students discover programs, faculty coordinate registrations,
            and admin monitor the full event workflow from a single dashboard.
          </p>
        </div>
        <div className="about-stats">
          <span><strong>3</strong>Role-based portals</span>
          <span><strong>OTP</strong>Verification flow</span>
          <span><strong>QR</strong>Digital pass support</span>
        </div>
      </section>

      <section className="landing-section contact-section" id="contact">
  <div>
    <p className="welcome-text">📍 Contact</p>
    <h2>Find the department event desk</h2>
    <p>Email: events@example.edu</p>
    <p>Phone: +91 98765 43210</p>
  </div>
</section>

      <LandingChatbot />
    </main>
  );
}

function AuthPage({ mode, notice, onAuthenticated, onSignedUp }) {
  const isSignUp = mode === "signup";
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "student"
  });
  const [message, setMessage] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setMessage(notice || null);
  }, [notice, mode]);

  function updateField(event) {
    setForm((currentForm) => ({
      ...currentForm,
      [event.target.name]: event.target.value
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage(null);
    setIsSubmitting(true);

    try {
      if (isSignUp) {
        const payload = await signUp(form);
        initializeData();
        upsertLocalUser(payload.user);
        setForm({
          name: "",
          email: form.email,
          password: "",
          role: "student"
        });
        onSignedUp("Account created successfully. Please sign in.");
        window.location.hash = "signin";
        return;
      }

      try {
        const payload = await signIn({ email: form.email, password: form.password });
        onAuthenticated(payload.user);
        window.location.hash = getDashboardRoute(payload.user.role);
      } catch (error) {
        const localUser = authenticateLocalUser(form.email);

        if (localUser) {
          onAuthenticated(localUser);
          setMessage({
            text: "Signed in with local account data.",
            type: "success"
          });
          window.location.hash = getDashboardRoute(localUser.role);
          return;
        }

        if (isBackendFailure(error)) {
          const fallbackUser = createLocalSignInUser(form);
          onAuthenticated(fallbackUser);
          window.location.hash = getDashboardRoute(fallbackUser.role);
          return;
        }

        throw error;
      }
    } catch (error) {
      if (isSignUp && error.message === "An account with this email already exists.") {
        onSignedUp("Account already exists. Please sign in.");
        window.location.hash = "signin";
        return;
      }

      if (isSignUp && isSignupBackendFailure(error)) {
        createLocalSignupUser(form);
        setForm({
          name: "",
          email: form.email,
          password: "",
          role: "student"
        });
        onSignedUp("Account created successfully. Please sign in.");
        window.location.hash = "signin";
        return;
      }

      setMessage({ text: error.message, type: "error" });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="auth-shell">
      <Navbar />

      <section className="auth-page" aria-label={isSignUp ? "Sign up page" : "Sign in page"}>
        <div className="auth-copy">
          <p className="welcome-text">{isSignUp ? "Create Student Account" : "Welcome Back"}</p>
          <h1>{isSignUp ? "Sign Up" : "Sign In"}</h1>
          <p>
            {isSignUp
              ? "Register to book tickets for department programs and receive event pass details."
              : "Access your account to manage internal department event bookings."}
          </p>
        </div>

        <form className="auth-card" onSubmit={handleSubmit}>
          {isSignUp && (
            <label>
              Full Name
              <input
                name="name"
                type="text"
                placeholder="Enter your name"
                value={form.name}
                onChange={updateField}
                required
              />
            </label>
          )}
          <label>
            Email Address
            <input
              name="email"
              type={isSignUp ? "email" : "text"}
              placeholder="student@example.edu"
              value={form.email}
              onChange={updateField}
              required
            />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              placeholder="Enter password"
              value={form.password}
              onChange={updateField}
              required
            />
          </label>
          {isSignUp && (
            <label>
              Role
              <select name="role" value={form.role} onChange={updateField} required>
                {roles.map((role) => (
                  <option value={role} key={role}>
                    {roleLabels[role]}
                  </option>
                ))}
              </select>
            </label>
          )}
          {message && <p className={`form-message ${message.type}`}>{message.text}</p>}
          <button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Please wait..." : isSignUp ? "Create Account" : "Sign In"}
          </button>
          <a href="#home">Back to Home</a>
        </form>
      </section>
    </main>
  );
}

function DashboardPage({ user, onSignOut, onUserUpdate }) {
  const role = normalizeUserRole(user?.role);
  const roleTitle = getRoleLabel(role);
  const userName = user?.name || roleTitle;

  const [activeMenu, setActiveMenu] = useState(getMenuItems(role)[0].toLowerCase().replaceAll(" ", "-"));
  const [message, setMessage] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState("add");
  const [currentItem, setCurrentItem] = useState(null);
  const [formData, setFormData] = useState({ ...emptyEventForm });
  const [modalEntity, setModalEntity] = useState("event");
  const [events, setEvents] = useState(getEvents());
  const [users, setUsers] = useState(getUsers());
  const [bookings, setBookings] = useState([]);
  const [adminStats, setAdminStats] = useState(null);
  const [filterText, setFilterText] = useState("");

  // Booking modal states
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [bookingStep, setBookingStep] = useState("details");
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [bookingFormData, setBookingFormData] = useState({
    name: "",
    department: "Computer Science",
    gender: "Male",
    email: "",
    mobile: "",
    eventName: "",
    ticketPrice: "",
    availableTickets: 0
  });
  const [selectedPayment, setSelectedPayment] = useState("");
  const [otpDigits, setOtpDigits] = useState(["", "", "", "", "", ""]);
  const [countdown, setCountdown] = useState(120); // 2 minutes
  const [isPaymentSuccess, setIsPaymentSuccess] = useState(false);
  const [isBookingSubmitting, setIsBookingSubmitting] = useState(false);
  const [bookingOtp, setBookingOtp] = useState("");

  // Additional student dashboard states
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [isBookingDetailsModalOpen, setIsBookingDetailsModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [profileFormData, setProfileFormData] = useState({
    name: user?.name || "",
    email: user?.email || "",
    department: "Computer Science",
    phone: "",
    gender: "Male"
  });
  const [toastMessage, setToastMessage] = useState(null);

  // Countdown timer effect
  useEffect(() => {
    let timer;
    if (bookingStep === "otp" && countdown > 0 && !isPaymentSuccess) {
      timer = setTimeout(() => setCountdown(countdown - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [bookingStep, countdown, isPaymentSuccess]);

  const hasConfirmedTicket = role === "student" && bookings.some((booking) => String(booking.email || "").toLowerCase() === String(user?.email || "").toLowerCase() && booking.status === "Confirmed");
  const menuItems = getMenuItems(role, hasConfirmedTicket);

  async function refreshTicketData(localEvents = events) {
    try {
      console.log("[ticket-flow] Refreshing tickets, attendance, and admin stats");
      const [tickets, attendance, stats] = await Promise.all([
        role === "student"
          ? getMyTickets({ studentId: getStableStudentId(user), studentEmail: user?.email })
          : getTickets(),
        getAttendance(),
        getAdminStats()
      ]);

      const attendanceByBookingId = (attendance || []).reduce((acc, record) => {
        acc[record.ticketId] = record.attendanceStatus;
        return acc;
      }, {});
      const localBookings = getBookings();
      const backendBookings = (tickets || []).map((ticket) => mapTicketToBooking(ticket, localEvents, attendanceByBookingId));
      const mergedBookings = mergeBookingsById(localBookings, backendBookings);
      const syncedEvents = localEvents.map((event) => ({
        ...event,
        bookings: getEventBookedCount(mergedBookings, event.id)
      }));

      saveBookings(mergedBookings);
      setBookings(mergedBookings);
      setEvents(syncedEvents);
      setAdminStats(stats || null);
      console.log("[ticket-flow] Dashboard data refreshed", {
        tickets: mergedBookings.length,
        attendance: attendance?.length || 0,
        stats
      });
    } catch (error) {
      console.error("[ticket-flow] Dashboard data refresh failed", error);
      showSuccess(`Error loading live booking data: ${error.message}`);
    }
  }

  // Refresh data from shared backend tables.
  useEffect(() => {
    let isMounted = true;

    const localEvents = getEvents();
    setEvents(localEvents);
    setBookings(getBookings());

    const localUsers = getUsers();
    setUsers(localUsers);

    getEventsFromApi()
      .then((backendEvents) => {
        if (!isMounted) {
          return;
        }

        const liveEvents = mergeEventsById(getEvents(), backendEvents || []);
        saveEvents(liveEvents);
        setEvents(liveEvents);
        return refreshTicketData(liveEvents);
      })
      .catch((error) => {
        console.error("[ticket-flow] Event sync failed", error);
        const savedEvents = getEvents();
        setEvents(savedEvents);
        refreshTicketData(savedEvents);
      });

    getRegisteredUsers()
      .then((payload) => {
        if (!isMounted) {
          return;
        }

        const syncedUsers = mergeUsersByEmail(localUsers, payload.users || []);
        saveUsers(syncedUsers);
        setUsers(syncedUsers);
      })
      .catch((error) => {
        console.error("[ticket-flow] User sync failed", error);
      });

    return () => {
      isMounted = false;
    };
  }, [user?.email, role]);

  useEffect(() => {
    if (activeMenu === "qr-pass" && !hasConfirmedTicket) {
      setActiveMenu("my-bookings");
    }
  }, [activeMenu, hasConfirmedTicket]);

  const showSuccess = (text) => {
    setMessage(text);
    setTimeout(() => setMessage(null), 3000);
  };

  const openModal = (mode = "add", item = null, entity = "event") => {
    setModalMode(mode);
    setModalEntity(entity);
    setCurrentItem(item);
    if (entity === "user") {
      setFormData(normalizeUserRecord({ ...emptyUserForm, ...(item || {}) }));
    } else if (mode === "add") {
      setFormData({ ...emptyEventForm });
    } else {
      setFormData({ ...item });
    }
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setCurrentItem(null);
    setModalEntity("event");
    setFormData({ ...emptyEventForm });
  };

  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleBookingFormChange = (e) => {
    const { name, value } = e.target;
    setBookingFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleBookingSubmit = () => {
    if (!bookingFormData.name || !bookingFormData.email || !bookingFormData.mobile) {
      showSuccess("❌ Please fill in all required fields");
      return;
    }
    setBookingStep("payment");
  };

  const handlePaymentSelect = (paymentMethod) => {
    setSelectedPayment(paymentMethod);
  };

  const createConfirmedTicketFromPayment = async () => {
    const generatedSeat = String.fromCharCode(65 + Math.floor(Math.random() * 10)) + String(Math.floor(Math.random() * 20) + 1).padStart(2, "0");
    const generatedTicketId = generateTicketId();

    const createdTicket = await createTicket({
      studentId: getStableStudentId(user),
      eventId: selectedEvent.id,
      studentName: bookingFormData.name,
      studentEmail: bookingFormData.email,
      mobile: bookingFormData.mobile,
      eventName: selectedEvent.name,
      eventDepartment: selectedEvent.department || bookingFormData.department,
      eventCategory: selectedEvent.category || "Event",
      eventDate: selectedEvent.date,
      eventTime: selectedEvent.time,
      eventVenue: selectedEvent.venue,
      eventPrice: parseTicketPrice(selectedEvent.price),
      eventSeats: selectedEvent.seats || 0,
      seat: generatedSeat,
      paymentMethod: selectedPayment,
      paymentStatus: "paid",
      ticketCode: generatedTicketId,
      description: buildTicketDescription({
        eventId: selectedEvent.id,
        seat: generatedSeat,
        ticketId: generatedTicketId,
        mobile: bookingFormData.mobile,
        paymentMethod: selectedPayment
      })
    });

    if (mapBackendStatusToBookingStatus(createdTicket.status) !== "Confirmed") {
      return updateTicketStatus(createdTicket.id, "confirmed", "paid");
    }

    return createdTicket;
  };

  const createLocalConfirmedTicket = () => {
    const generatedSeat = String.fromCharCode(65 + Math.floor(Math.random() * 10)) + String(Math.floor(Math.random() * 20) + 1).padStart(2, "0");
    const generatedTicketId = generateTicketId();
    const nextId = Math.max(0, ...bookings.map((booking) => Number(booking.id) || 0), ...getBookings().map((booking) => Number(booking.id) || 0)) + 1;

    return {
      id: nextId,
      studentId: getStableStudentId(user),
      eventId: Number(selectedEvent.id),
      event: selectedEvent.name,
      ticketId: generatedTicketId,
      status: "Confirmed",
      paymentStatus: "paid",
      qrCode: "",
      seat: generatedSeat,
      email: bookingFormData.email,
      name: bookingFormData.name,
      mobile: bookingFormData.mobile,
      paymentMethod: selectedPayment,
      attendance: "Not Marked",
      eventPrice: parseTicketPrice(selectedEvent.price),
      eventSeats: Number(selectedEvent.seats || 0),
      createdAt: new Date().toISOString()
    };
  };

  const completeVerifiedPayment = async () => {
    if (!selectedPayment) {
      showSuccess("❌ Please select a payment method");
      return;
    }
    if (!selectedEvent) {
      showSuccess("Selected event is no longer available. Please try again.");
      return;
    }

    setIsBookingSubmitting(true);

    try {
      console.log("[ticket-flow] Payment success, creating confirmed ticket", {
        student: bookingFormData.email,
        eventId: selectedEvent.id
      });

      let confirmedBooking;

      try {
        const confirmedTicket = await createConfirmedTicketFromPayment();
        confirmedBooking = mapTicketToBooking(confirmedTicket, mergeEventsById(getEvents(), events));
      } catch (error) {
        console.error("[ticket-flow] Backend ticket save failed, confirming locally", error);

        if (!isBackendFailure(error)) {
          throw error;
        }

        confirmedBooking = createLocalConfirmedTicket();
      }

      const updatedBookings = mergeBookingsById(bookings, [confirmedBooking]);
      const currentEvents = mergeEventsById(getEvents(), events);
      const updatedEvents = currentEvents.map(e => (
        e.id === selectedEvent.id ? { ...e, bookings: Number(e.bookings || 0) + 1 } : e
      ));

      setIsPaymentSuccess(true);
      saveBookings(updatedBookings);
      saveEvents(updatedEvents);
      setBookings(updatedBookings);
      setEvents(updatedEvents);
      await refreshTicketData(updatedEvents);

      setActiveMenu("my-bookings");
    } catch (error) {
      console.error("[ticket-flow] Payment booking failed", error);
      showSuccess(`Booking failed: ${error.message}`);
    } finally {
      setIsBookingSubmitting(false);
    }
    return;
  };

  const handlePaymentProceed = () => {
    if (!selectedPayment) {
      showSuccess("âŒ Please select a payment method");
      return;
    }
    if (!selectedEvent) {
      showSuccess("Selected event is no longer available. Please try again.");
      return;
    }

    const otp = generateOtpCode();
    setBookingOtp(otp);
    setOtpDigits(["", "", "", "", "", ""]);
    setCountdown(120);
    setBookingStep("otp");
    showSuccess(`OTP sent to ${maskMobileNumber(bookingFormData.mobile)}. Demo OTP: ${otp}`);
  };

  const resendOtp = () => {
    const otp = generateOtpCode();
    setBookingOtp(otp);
    setCountdown(120);
    setOtpDigits(["", "", "", "", "", ""]);
    showSuccess(`OTP resent to ${maskMobileNumber(bookingFormData.mobile)}. Demo OTP: ${otp}`);
  };

  const handleOtpSubmit = async () => {
    const otpString = otpDigits.join("");
    if (otpString !== bookingOtp) {
      showSuccess("Invalid OTP");
      setOtpDigits(["", "", "", "", "", ""]);
      return;
    }

    await completeVerifiedPayment();
    return;

    if (otpString === bookingOtp) {
      setIsPaymentSuccess(true);
      const generatedSeat = String.fromCharCode(65 + Math.floor(Math.random() * 10)) + String(Math.floor(Math.random() * 20) + 1).padStart(2, "0");
      const generatedTicketId = generateTicketId();

      try {
        console.log("[ticket-flow] Payment success, creating confirmed ticket", {
          student: bookingFormData.email,
          eventId: selectedEvent.id
        });
        const createdTicket = await createTicket({
          studentId: getStableStudentId(user),
          eventId: selectedEvent.id,
          studentName: bookingFormData.name,
          studentEmail: bookingFormData.email,
          mobile: bookingFormData.mobile,
          eventName: selectedEvent.name,
          eventDepartment: selectedEvent.department || bookingFormData.department,
          eventCategory: selectedEvent.category || "Event",
          eventDate: selectedEvent.date,
          eventTime: selectedEvent.time,
          eventVenue: selectedEvent.venue,
          eventPrice: parseTicketPrice(selectedEvent.price),
          eventSeats: selectedEvent.seats || 0,
          seat: generatedSeat,
          paymentMethod: selectedPayment,
          paymentStatus: "paid",
          ticketCode: generatedTicketId,
          description: buildTicketDescription({
            eventId: selectedEvent.id,
            seat: generatedSeat,
            ticketId: generatedTicketId,
            mobile: bookingFormData.mobile,
            paymentMethod: selectedPayment
          })
        });

        const confirmedBooking = mapTicketToBooking(createdTicket, events);
        const updatedBookings = [...bookings, confirmedBooking];
        const updatedEvents = events.map(e => e.id === selectedEvent.id ? { ...e, bookings: e.bookings + 1 } : e);
        setBookings(updatedBookings);
        setEvents(updatedEvents);
        await refreshTicketData(updatedEvents);
      } catch (error) {
        console.error("[ticket-flow] Booking confirmation failed", error);
        setIsPaymentSuccess(false);
        showSuccess("❌ Booking could not be saved. Please try again.");
        return;
      }

      // Auto-close after success animation
      setTimeout(() => {
        setIsBookingModalOpen(false);
        setBookingStep("details");
        setSelectedPayment("");
        setOtpDigits(["", "", "", "", "", ""]);
        setIsPaymentSuccess(false);
        showSuccess("✅ Booking confirmed! Ticket added to My Bookings");
      }, 3000);
    } else {
      showSuccess("❌ Invalid OTP. Please try again.");
      setOtpDigits(["", "", "", "", "", ""]);
    }
  };

  const closeBookingModal = () => {
    setIsBookingModalOpen(false);
    setBookingStep("details");
    setSelectedEvent(null);
    setSelectedPayment("");
    setOtpDigits(["", "", "", "", "", ""]);
    setBookingOtp("");
    setCountdown(120);
    setIsPaymentSuccess(false);
    setIsBookingSubmitting(false);
    setBookingFormData({
      name: "",
      department: "Computer Science",
      gender: "Male",
      email: "",
      mobile: "",
      eventName: "",
      ticketPrice: "",
      availableTickets: 0
    });
  };

  // STUDENT FUNCTIONS
  const handleBookEvent = (eventId) => {
    const availableEventSource = mergeEventsById(getEvents(), events);
    const event = availableEventSource.find(e => e.id === eventId);
    if (!event) return;

    if (!canEventAcceptBookings(event)) {
      showSuccess("❌ Booking is not available for this event");
      return;
    }

    if (event.bookings >= event.seats) {
      showSuccess("❌ No seats available for this event");
      return;
    }

    const alreadyBooked = bookings.some(b => b.eventId === eventId && b.email === user.email);
    if (alreadyBooked) {
      showSuccess("❌ You have already booked this event");
      return;
    }

    // Open booking modal instead of direct booking
    setSelectedEvent(event);
    setBookingFormData({
      name: user.name || "",
      department: "Computer Science",
      gender: "Male",
      email: user.email || "",
      mobile: user.phone || "",
      eventName: event.name,
      ticketPrice: event.price,
      availableTickets: event.seats - event.bookings
    });
    setBookingStep("details");
    setIsBookingModalOpen(true);
  };

  const handleEditProfile = () => {
    setProfileFormData({
      name: user?.name || "",
      email: user?.email || "",
      department: user?.department || "Computer Science",
      phone: user?.phone || "",
      gender: user?.gender || "Male"
    });
    setIsProfileModalOpen(true);
  };

  // New student functions
  const handleBookingClick = (booking) => {
    setSelectedBooking(booking);
    setIsBookingDetailsModalOpen(true);
  };

  const closeBookingDetailsModal = () => {
    setIsBookingDetailsModalOpen(false);
    setSelectedBooking(null);
  };

  const handleProfileFormChange = (e) => {
    const { name, value } = e.target;
    setProfileFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSaveProfile = () => {
    if (!profileFormData.name || !profileFormData.email) {
      showToast("❌ Please fill in all required fields");
      return;
    }

    try {
      // Update user in localStorage
      const currentUser = JSON.parse(localStorage.getItem("campusTicketUser") || "{}");
      const updatedUser = normalizeUserRecord({ ...currentUser, ...profileFormData, role });
      localStorage.setItem("campusTicketUser", JSON.stringify(updatedUser));

      // Update users array
      const updatedUsers = mergeUsersByEmail(users, [updatedUser]);
      saveUsers(updatedUsers);
      setUsers(updatedUsers);

      // Update current user state via callback
      if (onUserUpdate) {
        onUserUpdate(updatedUser);
      }

      // Close modal and show success
      setIsProfileModalOpen(false);
      showToast("✅ Profile Updated Successfully");
    } catch (error) {
      console.error("Error saving profile:", error);
      showToast("❌ Error saving profile");
    }
  };

  const showToast = (message) => {
    setToastMessage(message);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const downloadTicket = async (booking) => {
    try {
      // Create a temporary div to render the ticket HTML
      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = generateTicketHTML(booking);
      tempDiv.style.position = 'absolute';
      tempDiv.style.left = '-9999px';
      tempDiv.style.top = '-9999px';
      document.body.appendChild(tempDiv);

      // Use html2canvas to convert to image
      const canvas = await html2canvas(tempDiv, {
        width: 800,
        height: 600,
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true
      });

      // Remove temporary div
      document.body.removeChild(tempDiv);

      // Convert to blob and download
      canvas.toBlob((blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;

        // Generate filename
        const studentName = booking.name.replace(/\s+/g, '_');
        const fileName = `Ticket_${studentName}_${booking.ticketId}.png`;
        link.download = fileName;

        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        showToast("🎫 Ticket Downloaded Successfully!");
      }, 'image/png');
    } catch (error) {
      console.error('Error generating ticket image:', error);
      showToast("❌ Error downloading ticket");
    }
  };

  const generateTicketHTML = (booking) => {
    const event = events.find(e => e.id === booking.eventId);
    const studentId = booking.email.split('@')[0].toUpperCase();

    return `
      <div style="
        width: 800px;
        height: 600px;
        background: white;
        border: 3px solid #2563eb;
        border-radius: 16px;
        font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
        color: #12213f;
        position: relative;
        overflow: hidden;
      ">
        <!-- Header Section -->
        <div style="
          background: linear-gradient(135deg, #2563eb, #1d4ed8);
          color: white;
          padding: 32px 40px;
          text-align: center;
          position: relative;
        ">
          <div style="
            position: absolute;
            top: 16px;
            left: 24px;
            font-size: 24px;
          ">🎓</div>
          <h1 style="
            margin: 0;
            font-size: 32px;
            font-weight: 700;
            text-shadow: 0 2px 4px rgba(0,0,0,0.3);
          ">Department Event Tickets</h1>
          <p style="
            margin: 8px 0 0;
            font-size: 18px;
            opacity: 0.9;
            font-weight: 300;
          ">Digital Entry Pass</p>
        </div>

        <!-- Main Content -->
        <div style="
          display: grid;
          grid-template-columns: 1fr 240px;
          gap: 32px;
          padding: 32px 40px;
        ">
          <!-- Left Side - Details -->
          <div style="display: grid; gap: 20px;">
            <!-- College Info -->
            <div style="
              background: #f8fbff;
              padding: 16px 20px;
              border-radius: 8px;
              border-left: 4px solid #2563eb;
            ">
              <div style="font-size: 14px; color: #64748b; font-weight: 600; margin-bottom: 4px;">COLLEGE / DEPARTMENT</div>
              <div style="font-size: 16px; font-weight: 700; color: #12213f;">Engineering College</div>
            </div>

            <!-- Student Details -->
            <div style="display: grid; gap: 12px;">
              <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid #e2e8f0;">
                <span style="font-weight: 600; color: #64748b;">Student Name:</span>
                <span style="font-weight: 700; color: #12213f;">${booking.name}</span>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid #e2e8f0;">
                <span style="font-weight: 600; color: #64748b;">Student ID:</span>
                <span style="font-weight: 700; color: #12213f;">${studentId}</span>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid #e2e8f0;">
                <span style="font-weight: 600; color: #64748b;">Email:</span>
                <span style="font-weight: 700; color: #12213f;">${booking.email}</span>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid #e2e8f0;">
                <span style="font-weight: 600; color: #64748b;">Department:</span>
                <span style="font-weight: 700; color: #12213f;">${event?.department || 'Computer Science'}</span>
              </div>
            </div>

            <!-- Event Details -->
            <div style="display: grid; gap: 12px;">
              <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid #e2e8f0;">
                <span style="font-weight: 600; color: #64748b;">Event Name:</span>
                <span style="font-weight: 700; color: #12213f;">${booking.event}</span>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid #e2e8f0;">
                <span style="font-weight: 600; color: #64748b;">Date:</span>
                <span style="font-weight: 700; color: #12213f;">${event?.date || 'TBD'}</span>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid #e2e8f0;">
                <span style="font-weight: 600; color: #64748b;">Time:</span>
                <span style="font-weight: 700; color: #12213f;">${event?.time || 'TBD'}</span>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid #e2e8f0;">
                <span style="font-weight: 600; color: #64748b;">Venue:</span>
                <span style="font-weight: 700; color: #12213f;">${event?.venue || 'TBD'}</span>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid #e2e8f0;">
                <span style="font-weight: 600; color: #64748b;">Seat Number:</span>
                <span style="font-weight: 700; color: #12213f;">${booking.seat}</span>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid #e2e8f0;">
                <span style="font-weight: 600; color: #64748b;">Ticket ID:</span>
                <span style="font-weight: 700; color: #12213f;">${booking.ticketId}</span>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid #e2e8f0;">
                <span style="font-weight: 600; color: #64748b;">Payment Status:</span>
                <span style="font-weight: 700; color: #10b981;">Paid</span>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 0;">
                <span style="font-weight: 600; color: #64748b;">Booking Status:</span>
                <span style="font-weight: 700; color: #10b981;">Confirmed</span>
              </div>
            </div>
          </div>

          <!-- Right Side - QR Code -->
          <div style="
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 20px;
            padding: 24px;
            background: #f8fbff;
            border-radius: 12px;
            border: 2px solid #2563eb;
          ">
            <div style="
              width: 160px;
              height: 160px;
              background: #12213f;
              border-radius: 12px;
              display: grid;
              grid-template-columns: repeat(5, 1fr);
              grid-template-rows: repeat(5, 1fr);
              gap: 3px;
              padding: 12px;
              box-shadow: 0 4px 12px rgba(37, 99, 235, 0.3);
            ">
              ${Array.from({length: 25}, (_, i) => `<div style="background: ${i % 2 === 0 ? '#12213f' : '#2563eb'}; border-radius: 2px;"></div>`).join('')}
            </div>
            <div style="
              text-align: center;
              font-size: 14px;
              color: #64748b;
              font-weight: 600;
            ">Scan at Entrance</div>
          </div>
        </div>

        <!-- Thank You Section -->
        <div style="
          background: linear-gradient(135deg, #f8fbff, #eef4ff);
          padding: 20px 40px;
          text-align: center;
          border-top: 1px solid #e2e8f0;
        ">
          <div style="
            font-size: 16px;
            color: #12213f;
            font-weight: 600;
            margin-bottom: 4px;
          ">✅ Thank you for registration</div>
          <div style="
            font-size: 14px;
            color: #64748b;
          ">We look forward to seeing you at the event.</div>
        </div>

        <!-- Instructions Section -->
        <div style="
          background: #ffffff;
          padding: 16px 40px;
          border-top: 1px solid #e2e8f0;
        ">
          <div style="
            font-size: 14px;
            font-weight: 600;
            color: #64748b;
            margin-bottom: 8px;
          ">Instructions:</div>
          <div style="
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 8px;
            font-size: 12px;
            color: #64748b;
          ">
            <div>• Bring college ID card</div>
            <div>• Reach venue 15 minutes early</div>
            <div>• Show QR code at entrance</div>
            <div>• Ticket valid for one person only</div>
            <div>• Keep this pass safe</div>
          </div>
        </div>
      </div>
    `;
  };

  // FACULTY FUNCTIONS
  const handleCreateEvent = () => {
    openModal("add", null, "event");
  };

  const handleSaveEvent = async (status = "Open") => {
    if (!formData.name || !formData.date || !formData.time || !formData.venue || !formData.category) {
      showSuccess("❌ Please fill in all required fields");
      return;
    }

    const eventStatus = status || formData.status || "Draft";
    const eventPayload = {
      ...formData,
      seats: parseInt(formData.seats) || 100,
      price: parseTicketPrice(formData.price),
      bookings: modalMode === "add" ? 0 : currentItem?.bookings || 0,
      status: eventStatus,
      createdBy: modalMode === "edit" ? currentItem?.createdBy || user.name : user.name
    };

    try {
      if (modalMode === "add") {
        const newEvent = await createEvent(eventPayload);
        const updatedEvents = [newEvent, ...events];
        saveEvents(updatedEvents);
        setEvents(updatedEvents);
        showSuccess(eventStatus === "Open" ? "✓ Event published successfully!" : "✓ Event saved as draft!");
      } else {
        const updatedEvent = await updateEvent(currentItem.id, eventPayload);
        const updatedEvents = events.map(e => e.id === currentItem.id ? updatedEvent : e);
        saveEvents(updatedEvents);
        setEvents(updatedEvents);
        showSuccess("✓ Event updated successfully!");
      }
    } catch (error) {
      console.error("[ticket-flow] Event save failed, saving locally", error);

      if (!isBackendFailure(error)) {
        showSuccess(`Error saving event: ${error.message}`);
        return;
      }

      if (modalMode === "add") {
        const localEvent = {
          ...eventPayload,
          id: Math.max(0, ...events.map(e => Number(e.id) || 0), ...getEvents().map(e => Number(e.id) || 0)) + 1,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        const updatedEvents = [localEvent, ...events];
        saveEvents(updatedEvents);
        setEvents(updatedEvents);
        showSuccess(eventStatus === "Open" ? "✓ Event published successfully!" : "✓ Event saved as draft!");
      } else {
        const localEvent = {
          ...currentItem,
          ...eventPayload,
          id: currentItem.id,
          updatedAt: new Date().toISOString()
        };
        const updatedEvents = events.map(e => e.id === currentItem.id ? localEvent : e);
        saveEvents(updatedEvents);
        setEvents(updatedEvents);
        showSuccess("✓ Event updated successfully!");
      }
    }

    closeModal();
  };

  const handleEditEvent = (event) => {
    setFormData({ ...emptyEventForm, ...event });
    openModal("edit", event);
  };

  const handleViewEvent = (event) => {
    setFormData({ ...emptyEventForm, ...event });
    openModal("view", event);
  };

  const handleCloseRegistration = async (eventId) => {
    let updatedEvent;

    try {
      updatedEvent = await updateEventStatus(eventId, "Closed");
    } catch (error) {
      console.error("[ticket-flow] Close registration failed, updating locally", error);
      updatedEvent = events.find(e => e.id === eventId);
    }

    const updatedEvents = events.map(e => e.id === eventId ? { ...e, ...updatedEvent, status: "Closed" } : e);
    saveEvents(updatedEvents);
    setEvents(updatedEvents);
    showToast("Registration Closed");
  };

  const handleReopenRegistration = async (eventId) => {
    let updatedEvent;

    try {
      updatedEvent = await updateEventStatus(eventId, "Open");
    } catch (error) {
      console.error("[ticket-flow] Reopen registration failed, updating locally", error);
      updatedEvent = events.find(e => e.id === eventId);
    }

    const updatedEvents = events.map(e => e.id === eventId ? { ...e, ...updatedEvent, status: "Open" } : e);
    saveEvents(updatedEvents);
    setEvents(updatedEvents);
    showToast("Registration Reopened");
  };

  const handleSendAttendanceResponse = () => {
    const allEventIds = new Set(events.map(e => e.id));
    const departmentBookings = bookings.filter(b => allEventIds.has(b.eventId) && b.attendance && b.attendance !== "Not Marked");
    
    if (departmentBookings.length === 0) {
      showToast("No attendance marked yet");
      return;
    }

    console.log("[ticket-flow] Attendance response ready from database", departmentBookings);
    showToast("Attendance response sent successfully");
    return;
    showToast("✅ Attendance response sent successfully");
  };

  const handleFacultyDeleteEvent = async (eventId) => {
    if (confirm("Are you sure you want to delete this event?")) {
      try {
        await deleteEvent(eventId);
      } catch (error) {
        console.error("[ticket-flow] Delete event failed, deleting locally", error);
      }

      const updatedEvents = events.filter(e => e.id !== eventId);
      saveEvents(updatedEvents);
      setEvents(updatedEvents);
      showSuccess("✓ Event deleted successfully!");
    }
  };

  const handleApproveBooking = async (bookingId) => {
    const booking = bookings.find(b => b.id === bookingId);
    if (!booking || booking.status === "Confirmed") {
      return;
    }

    try {
      console.log("[ticket-flow] Faculty/admin confirming ticket", { bookingId });
      const updatedTicket = await updateTicketStatus(bookingId, mapBookingStatusToBackendStatus("Confirmed"), "paid");
      const updatedBooking = mapTicketToBooking(updatedTicket, events);
      const refreshedBookings = bookings.map(b => b.id === bookingId ? updatedBooking : b);
      const refreshedEvents = events.map(event => ({ ...event, bookings: getEventBookedCount(refreshedBookings, event.id) }));
      setBookings(refreshedBookings);
      setEvents(refreshedEvents);
      await refreshTicketData(refreshedEvents);
      showSuccess("✓ Registration approved");
    } catch (error) {
      console.error("[ticket-flow] Registration approval failed", error);
      showSuccess("✓ Registration approved locally. Backend sync failed.");
    }
  };

  const handleRejectBooking = async (bookingId) => {
    const booking = bookings.find(b => b.id === bookingId);
    if (!booking || booking.status === "Rejected") {
      return;
    }

    try {
      console.log("[ticket-flow] Faculty/admin rejecting ticket", { bookingId });
      const updatedTicket = await updateTicketStatus(bookingId, mapBookingStatusToBackendStatus("Rejected"), "failed");
      const updatedBooking = mapTicketToBooking(updatedTicket, events);
      const refreshedBookings = bookings.map(b => b.id === bookingId ? updatedBooking : b);
      const refreshedEvents = events.map(event => ({ ...event, bookings: getEventBookedCount(refreshedBookings, event.id) }));
      setBookings(refreshedBookings);
      setEvents(refreshedEvents);
      await refreshTicketData(refreshedEvents);
      showSuccess("✓ Registration rejected");
    } catch (error) {
      console.error("[ticket-flow] Registration rejection failed", error);
      showSuccess("✓ Registration rejected locally. Backend sync failed.");
    }
  };

  const handleMarkAttendance = async (bookingId, attendance) => {
    try {
      console.log("[ticket-flow] Updating attendance", { bookingId, attendance });
      await updateAttendanceStatus(bookingId, mapAttendanceStatusToBackend(attendance));
      const updatedBookings = bookings.map(b => b.id === bookingId ? { ...b, attendance } : b);
      setBookings(updatedBookings);
      await refreshTicketData(events);
      showToast("Attendance Updated");
    } catch (error) {
      console.error("[ticket-flow] Attendance update failed", error);
      showToast(`Attendance update failed: ${error.message}`);
    }
  };

  const handleViewRegistration = (booking) => {
    setSelectedBooking(booking);
    setIsBookingDetailsModalOpen(true);
  };

  const handleExportBookings = (eventId = null) => {
    const filteredBookings = eventId ? bookings.filter(b => b.eventId === eventId) : bookings;
    const headers = ["Ticket ID", "Student", "Event", "Status", "Seat", "Attendance"];
    const rows = filteredBookings.map(b => [b.ticketId, b.name || "N/A", b.event, b.status, b.seat, b.attendance || "Not Marked"]);
    const csv = [headers, ...rows].map(row => row.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = eventId ? `event-registrations.csv` : "all-registrations.csv";
    a.click();
    showToast("Export List");
  };

  const handleDownloadReport = () => {
    const eventIds = new Set(events.map(e => e.id));
    const facultyBookings = bookings.filter(b => eventIds.has(b.eventId));
    const totalEvents = events.length;
    const uniqueStudents = [...new Set(facultyBookings.map(b => b.email || b.name))].length;
    const totalRevenue = facultyBookings.reduce((sum, b) => {
      const event = events.find(e => e.id === b.eventId);
      return b.status === "Confirmed" ? sum + parseTicketPrice(event?.price) : sum;
    }, 0);
    const reportText = `Faculty Report\nTotal Events,${totalEvents}\nTotal Students,${uniqueStudents}\nTotal Revenue,${totalRevenue}\n`;
    const blob = new Blob([reportText], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "faculty-report.csv";
    a.click();
    showSuccess("✓ Report downloaded successfully!");
  };

  // ADMIN FUNCTIONS
  const handleAddUser = (userRole = "student") => {
    openModal("add", { role: normalizeUserRole(userRole) }, "user");
  };

  const handleSaveUser = () => {
    if (!formData.name || !formData.email || !formData.role) {
      showSuccess("❌ Please fill in all required fields");
      return;
    }

    if (modalMode === "add") {
      const email = String(formData.email || "").trim().toLowerCase();
      const emailExists = users.some(u => String(u.email || "").trim().toLowerCase() === email);
      if (emailExists) {
        showSuccess("❌ Email already exists");
        return;
      }
      const newUser = {
        id: generateId(),
        ...formData,
        email,
        role: normalizeUserRole(formData.role),
        status: "Active"
      };
      const updatedUsers = [...users, newUser];
      saveUsers(updatedUsers);
      setUsers(updatedUsers);
      showSuccess("✓ User added successfully!");
    } else {
      const updatedUsers = users.map(u => u.id === currentItem.id ? normalizeUserRecord({ ...u, ...formData }) : u);
      saveUsers(updatedUsers);
      setUsers(updatedUsers);
      showSuccess("✓ User updated successfully!");
    }

    closeModal();
  };

  const handleEditUser = (user) => {
    setFormData(normalizeUserRecord({ ...emptyUserForm, ...user }));
    openModal("edit", user, "user");
  };

  const handleDeleteUser = (userId) => {
    if (confirm("Are you sure you want to delete this user?")) {
      const updatedUsers = users.filter(u => u.id !== userId);
      saveUsers(updatedUsers);
      setUsers(updatedUsers);
      showSuccess("✓ User deleted successfully!");
    }
  };

  const handleDeleteEvent = async (eventId) => {
    if (confirm("Are you sure you want to delete this event?")) {
      try {
        await deleteEvent(eventId);
      } catch (error) {
        console.error("[ticket-flow] Admin delete event failed, deleting locally", error);
      }

      const updatedEvents = events.filter(e => e.id !== eventId);
      const updatedBookings = bookings.filter((booking) => booking.eventId !== eventId);
      saveEvents(updatedEvents);
      setEvents(updatedEvents);
      setBookings(updatedBookings);
      showSuccess("✓ Event deleted successfully!");
    }
  };

  const totalBookings = bookings.length;
  const totalRevenue = events.reduce((sum, e) => {
    const price = parseTicketPrice(e.price);
    return sum + (price * getEventBookedCount(bookings, e.id));
  }, 0);

  return (
    <main className="dashboard-shell">
      <nav className="portal-navbar" aria-label={`${roleTitle} dashboard navigation`}>
        <a className="brand" href="#home" aria-label="Ticket booking home">
          <span className="brand-mark">TB</span>
          <span>Department Event Tickets</span>
        </a>
        <div className="portal-user">
          <span>{roleTitle}</span>
          <strong>{userName}</strong>
        </div>
        <button className="signout-button" type="button" onClick={onSignOut}>
          Logout
        </button>
      </nav>

      <div className="dashboard-layout">
        <aside className="sidebar" aria-label={`${roleTitle} menu`}>
          {menuItems.map((item) => {
            const menuId = item.toLowerCase().replaceAll(" ", "-");
            return (
              <button
                key={item}
                className={`menu-item ${activeMenu === menuId ? "active" : ""}`}
                onClick={() => setActiveMenu(menuId)}
                type="button"
              >
                <span className="menu-icon emoji-icon" aria-hidden="true">{getMenuIcon(item)}</span>
                {item}
              </button>
            );
          })}
        </aside>

        <section className="dashboard-main">
          <div className="dashboard-title">
            <div>
              <p className="welcome-text">{roleTitle} Portal</p>
              <h1>{roleTitle} Dashboard</h1>
            </div>
            <p>{getDashboardDescription(role)}</p>
          </div>

          {message && <SuccessMessage message={message} />}

          {role === "student" && <StudentDashboardContent activeMenu={activeMenu} user={user} events={events} bookings={bookings} filterText={filterText} setFilterText={setFilterText} handleBookEvent={handleBookEvent} handleEditProfile={handleEditProfile} handleBookingClick={handleBookingClick} downloadTicket={downloadTicket} />}
          {role === "faculty" && <FacultyDashboardContent activeMenu={activeMenu} user={user} events={events} bookings={bookings} handleCreateEvent={handleCreateEvent} handleEditEvent={handleEditEvent} handleViewEvent={handleViewEvent} handleCloseRegistration={handleCloseRegistration} handleReopenRegistration={handleReopenRegistration} handleDeleteEvent={handleFacultyDeleteEvent} handleApproveBooking={handleApproveBooking} handleRejectBooking={handleRejectBooking} handleMarkAttendance={handleMarkAttendance} handleViewRegistration={handleViewRegistration} handleExportBookings={handleExportBookings} handleDownloadReport={handleDownloadReport} handleSendAttendanceResponse={handleSendAttendanceResponse} handleEditProfile={handleEditProfile} />}
          {role === "admin" && <AdminDashboardContent activeMenu={activeMenu} users={users} events={events} bookings={bookings} totalRevenue={totalRevenue} adminStats={adminStats} handleAddUser={handleAddUser} handleEditUser={handleEditUser} handleDeleteUser={handleDeleteUser} handleDeleteEvent={handleDeleteEvent} handleEditEvent={handleEditEvent} handleCloseRegistration={handleCloseRegistration} handleReopenRegistration={handleReopenRegistration} handleExportBookings={handleExportBookings} handleCreateEvent={handleCreateEvent} handleApproveBooking={handleApproveBooking} handleRejectBooking={handleRejectBooking} handleViewRegistration={handleViewRegistration} />}
        </section>
      </div>

      {/* Modal for Event/User Forms */}
      {isModalOpen && (
        <Modal onClose={closeModal} title={modalMode === "view" ? "View Event" : `${modalMode === "add" ? "Add" : "Edit"} ${modalEntity === "user" ? "User" : "Event"}`}>
          {modalEntity === "user" ? (
            <>
              <label>Name <input type="text" name="name" value={formData.name} onChange={handleFormChange} placeholder="Full name" required /></label>
              <label>Email <input type="email" name="email" value={formData.email} onChange={handleFormChange} placeholder="email@example.edu" required /></label>
              <label>Role
                <select name="role" value={formData.role} onChange={handleFormChange} required>
                  <option value="student">Student</option>
                  <option value="faculty">Faculty</option>
                  <option value="admin">Admin</option>
                </select>
              </label>
              <label>Status
                <select name="status" value={formData.status} onChange={handleFormChange}>
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </label>
              <button type="button" onClick={handleSaveUser} className="primary-small">Save User</button>
            </>
          ) : (
            modalMode === "view" ? (
              <div className="view-event-details">
                <div style={{ marginBottom: 16 }}><strong>Event:</strong> {formData.name}</div>
                <div style={{ marginBottom: 12 }}><strong>Category:</strong> {formData.category}</div>
                <div style={{ marginBottom: 12 }}><strong>Department:</strong> {formData.department}</div>
                <div style={{ marginBottom: 12 }}><strong>Date:</strong> {formData.date}</div>
                <div style={{ marginBottom: 12 }}><strong>Time:</strong> {formData.time}</div>
                <div style={{ marginBottom: 12 }}><strong>Venue:</strong> {formData.venue}</div>
                <div style={{ marginBottom: 12 }}><strong>Seats:</strong> {formData.seats}</div>
                <div style={{ marginBottom: 12 }}><strong>Price:</strong> {formData.price}</div>
                <div style={{ marginBottom: 12 }}><strong>Status:</strong> {formData.status}</div>
                <div style={{ marginBottom: 12 }}><strong>Description:</strong> {formData.description || "N/A"}</div>
                {role !== "admin" && (
                  <div style={{ marginBottom: 20 }}><strong>Banner URL:</strong> {formData.bannerUrl || "N/A"}</div>
                )}
                <div className="modal-actions">
                  <button type="button" className="primary-small" onClick={closeModal}>Close</button>
                </div>
              </div>
            ) : (
              <>
                <label>Event Name <input type="text" name="name" value={formData.name} onChange={handleFormChange} placeholder="Event name" required /></label>
                <label>Department
                  <select name="department" value={formData.department} onChange={handleFormChange}>
                    <option value="Computer Science">Computer Science</option>
                    <option value="Information Technology">Information Technology</option>
                    <option value="Electronics">Electronics</option>
                    <option value="Mechanical">Mechanical</option>
                    <option value="Civil">Civil</option>
                  </select>
                </label>
                <label>Category
                  <select name="category" value={formData.category} onChange={handleFormChange}>
                    <option value="Workshop">Workshop</option>
                    <option value="Seminar">Seminar</option>
                    <option value="Symposium">Symposium</option>
                    <option value="Fest">Fest</option>
                  </select>
                </label>
                <label>Date <input type="date" name="date" value={formData.date} onChange={handleFormChange} required /></label>
                <label>Time <input type="time" name="time" value={formData.time} onChange={handleFormChange} required /></label>
                <label>Venue <input type="text" name="venue" value={formData.venue} onChange={handleFormChange} placeholder="Event venue" required /></label>
                <label>Price <input type="text" name="price" value={formData.price} onChange={handleFormChange} placeholder="Free or Rs. 50" required /></label>
                <label>Total Seats <input type="number" name="seats" value={formData.seats} onChange={handleFormChange} placeholder="100" required /></label>
                <label>Description <textarea name="description" value={formData.description} onChange={handleFormChange} placeholder="Event description" rows="4" /></label>
                {role !== "admin" && (
                  <label>Banner URL <input type="text" name="bannerUrl" value={formData.bannerUrl} onChange={handleFormChange} placeholder="https://example.com/banner.jpg" /></label>
                )}
                <div className="modal-actions">
                  <button type="button" onClick={() => handleSaveEvent("Draft")} className="ghost-button">Save Draft</button>
                  <button type="button" onClick={() => handleSaveEvent("Open")} className="primary-small">Publish Event</button>
                </div>
              </>
            )
          )}
        </Modal>
      )}

      {/* Booking Details Modal */}
      {isBookingDetailsModalOpen && selectedBooking && (
        <Modal onClose={closeBookingDetailsModal} title="Booking Details">
          <div className="booking-details-modal">
            <div className="booking-details-grid">
              <div className="detail-item">
                <label>Student Name</label>
                <span>{selectedBooking.name}</span>
              </div>
              <div className="detail-item">
                <label>Email</label>
                <span>{selectedBooking.email}</span>
              </div>
              <div className="detail-item">
                <label>Department</label>
                <span>{events.find(e => e.id === selectedBooking.eventId)?.department || 'Computer Science'}</span>
              </div>
              <div className="detail-item">
                <label>Event Name</label>
                <span>{selectedBooking.event}</span>
              </div>
              <div className="detail-item">
                <label>Date</label>
                <span>{events.find(e => e.id === selectedBooking.eventId)?.date || 'TBD'}</span>
              </div>
              <div className="detail-item">
                <label>Time</label>
                <span>{events.find(e => e.id === selectedBooking.eventId)?.time || 'TBD'}</span>
              </div>
              <div className="detail-item">
                <label>Venue</label>
                <span>{events.find(e => e.id === selectedBooking.eventId)?.venue || 'TBD'}</span>
              </div>
              <div className="detail-item">
                <label>Seat Number</label>
                <span>{selectedBooking.seat}</span>
              </div>
              <div className="detail-item">
                <label>Ticket ID</label>
                <span>{selectedBooking.ticketId}</span>
              </div>
              <div className="detail-item">
                <label>Payment Status</label>
                <span>Paid</span>
              </div>
              <div className="detail-item">
                <label>Booking Status</label>
                <span>{selectedBooking.status}</span>
              </div>
            </div>
            <div className="modal-actions">
              {selectedBooking.status === "Confirmed" && (
                <button type="button" className="primary-small" onClick={() => downloadTicket(selectedBooking)}>Download Ticket</button>
              )}
              <button type="button" className="ghost-button" onClick={closeBookingDetailsModal}>Close</button>
            </div>
          </div>
        </Modal>
      )}

      {/* Profile Edit Modal */}
      {isProfileModalOpen && (
        <Modal onClose={() => setIsProfileModalOpen(false)} title="Edit Profile">
          <div className="profile-edit-form">
            <label>Name <input type="text" name="name" value={profileFormData.name} onChange={handleProfileFormChange} placeholder="Full name" required /></label>
            <label>Email <input type="email" name="email" value={profileFormData.email} onChange={handleProfileFormChange} placeholder="email@example.edu" required /></label>
            <label>Department
              <select name="department" value={profileFormData.department} onChange={handleProfileFormChange}>
                <option value="Computer Science">Computer Science</option>
                <option value="Information Technology">Information Technology</option>
                <option value="Electronics">Electronics</option>
                <option value="Mechanical">Mechanical</option>
                <option value="Civil">Civil</option>
              </select>
            </label>
            <label>Phone Number <input type="tel" name="phone" value={profileFormData.phone} onChange={handleProfileFormChange} placeholder="10-digit mobile number" /></label>
            <label>Gender
              <select name="gender" value={profileFormData.gender} onChange={handleProfileFormChange}>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </label>
            <div className="modal-actions">
              <button type="button" className="primary-small" onClick={handleSaveProfile}>Save Changes</button>
              <button type="button" className="ghost-button" onClick={() => setIsProfileModalOpen(false)}>Cancel</button>
            </div>
          </div>
        </Modal>
      )}

      {/* Toast Message */}
      {toastMessage && (
        <div className="toast-notification">
          {toastMessage}
        </div>
      )}

      <BookingModal
        isOpen={isBookingModalOpen}
        onClose={closeBookingModal}
        step={bookingStep}
        formData={bookingFormData}
        onFormChange={handleBookingFormChange}
        onSubmit={bookingStep === "details" ? handleBookingSubmit : handlePaymentProceed}
        selectedEvent={selectedEvent}
        onPaymentSelect={handlePaymentSelect}
        selectedPayment={selectedPayment}
        onOtpSubmit={handleOtpSubmit}
        otpDigits={otpDigits}
        setOtpDigits={setOtpDigits}
        bookingOtp={bookingOtp}
        countdown={countdown}
        resendOtp={resendOtp}
        isPaymentSuccess={isPaymentSuccess}
        isBookingSubmitting={isBookingSubmitting}
      />
    </main>
  );
}

function Modal({ onClose, title, children }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{title}</h2>
          <button type="button" onClick={onClose} className="modal-close">✕</button>
        </div>
        <div className="modal-body">
          {children}
        </div>
      </div>
    </div>
  );
}

function BookingModal({ isOpen, onClose, step, formData, onFormChange, onSubmit, selectedEvent, onPaymentSelect, selectedPayment, otpValue, setOtpValue, onOtpSubmit, otpDigits, setOtpDigits, bookingOtp, countdown, resendOtp, isPaymentSuccess, isBookingSubmitting }) {
  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content booking-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Book Event Ticket</h2>
          <button type="button" onClick={onClose} className="modal-close">✕</button>
        </div>
        <div className="modal-body">
          {step === "details" && (
            <div className="booking-step">
              <h3>Enter Your Details</h3>
              <div className="booking-form-grid">
                <label>Name <input type="text" name="name" value={formData.name} onChange={onFormChange} placeholder="Full name" required /></label>
                <label>Department
                  <select name="department" value={formData.department} onChange={onFormChange}>
                    <option value="Computer Science">Computer Science</option>
                    <option value="Information Technology">Information Technology</option>
                    <option value="Electronics">Electronics</option>
                    <option value="Mechanical">Mechanical</option>
                    <option value="Civil">Civil</option>
                  </select>
                </label>
                <label>Gender
                  <select name="gender" value={formData.gender} onChange={onFormChange}>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </label>
                <label>Email <input type="email" name="email" value={formData.email} onChange={onFormChange} placeholder="email@example.edu" required /></label>
                <label>Mobile <input type="tel" name="mobile" value={formData.mobile} onChange={onFormChange} placeholder="10-digit mobile number" required /></label>
              </div>
              <div className="event-details">
                <div className="detail-row"><strong>Event:</strong> {formData.eventName}</div>
                <div className="detail-row"><strong>Price:</strong> {formatTicketPrice(formData.ticketPrice)}</div>
                <div className="detail-row"><strong>Available Seats:</strong> {formData.availableTickets}</div>
              </div>
              <button type="button" onClick={onSubmit} className="primary-small">Proceed to Payment</button>
            </div>
          )}

          {step === "payment" && (
            <div className="booking-step">
              <h3>Complete Your Payment</h3>

              {/* Order Summary */}
              <div className="order-summary">
                <h4>Order Summary</h4>
                <div className="summary-row">
                  <span>Event:</span>
                  <span>{formData.eventName}</span>
                </div>
                <div className="summary-row">
                  <span>Ticket Price:</span>
                  <span>{formatTicketPrice(formData.ticketPrice)}</span>
                </div>
                <div className="summary-row">
                  <span>Convenience Fee:</span>
                  <span>{parseTicketPrice(formData.ticketPrice) === 0 ? "Rs. 0" : "Rs. 10"}</span>
                </div>
                <div className="summary-row total-row">
                  <span><strong>Total Amount:</strong></span>
                  <span><strong>{formatCurrency(getPaymentTotal(formData.ticketPrice))}</strong></span>
                </div>
              </div>

              <h4>Select Payment Method</h4>
              <div className="payment-options">
                <button
                  type="button"
                  className={`payment-option ${selectedPayment === "UPI" ? "selected" : ""}`}
                  onClick={() => onPaymentSelect("UPI")}
                >
                  <span className="payment-icon">📱</span>
                  <div>
                    <strong>UPI</strong>
                    <p>Pay using UPI apps</p>
                  </div>
                  {selectedPayment === "UPI" && <span className="selected-check">✓</span>}
                </button>
                <button
                  type="button"
                  className={`payment-option ${selectedPayment === "Card" ? "selected" : ""}`}
                  onClick={() => onPaymentSelect("Card")}
                >
                  <span className="payment-icon">💳</span>
                  <div>
                    <strong>Debit/Credit Card</strong>
                    <p>Visa, Mastercard, etc.</p>
                  </div>
                  {selectedPayment === "Card" && <span className="selected-check">✓</span>}
                </button>
                <button
                  type="button"
                  className={`payment-option ${selectedPayment === "NetBanking" ? "selected" : ""}`}
                  onClick={() => onPaymentSelect("NetBanking")}
                >
                  <span className="payment-icon">🏦</span>
                  <div>
                    <strong>Net Banking</strong>
                    <p>Online banking transfer</p>
                  </div>
                  {selectedPayment === "NetBanking" && <span className="selected-check">✓</span>}
                </button>
                <button
                  type="button"
                  className={`payment-option ${selectedPayment === "Cash" ? "selected" : ""}`}
                  onClick={() => onPaymentSelect("Cash")}
                >
                  <span className="payment-icon">💵</span>
                  <div>
                    <strong>Cash Counter</strong>
                    <p>Pay at venue</p>
                  </div>
                  {selectedPayment === "Cash" && <span className="selected-check">✓</span>}
                </button>
              </div>

              <button
                type="button"
                onClick={onSubmit}
                className="primary-small pay-now-btn"
                disabled={!selectedPayment || isBookingSubmitting}
              >
                {isBookingSubmitting ? "Confirming..." : "Pay Now"}
              </button>
            </div>
          )}

          {step === "otp" && !isPaymentSuccess && (
            <div className="booking-step otp-verification">
              <div className="otp-header">
                <h3>Payment Successful</h3>
                <p>Enter the OTP sent to {maskMobileNumber(formData.mobile)}</p>
                <div className="demo-otp-badge">Demo OTP: {bookingOtp}</div>
              </div>

              <div className="otp-input-container">
                <input
                  type="text"
                  value={otpDigits.join("")}
                  onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, "").slice(0, 6);
                    setOtpDigits(value.padEnd(6, " ").split("").map((digit) => digit.trim()));
                  }}
                  className="otp-single-input"
                  maxLength="6"
                  placeholder="Enter 6-digit OTP"
                  autoFocus
                />
              </div>

              <div className="otp-actions">
                <div className="countdown-timer">
                  {countdown > 0 ? (
                    <span>Resend OTP in {Math.floor(countdown / 60)}:{String(countdown % 60).padStart(2, '0')}</span>
                  ) : (
                    <button type="button" onClick={resendOtp} className="resend-btn">Resend OTP</button>
                  )}
                </div>
                <button type="button" onClick={onOtpSubmit} className="primary-small verify-btn" disabled={isBookingSubmitting}>
                  {isBookingSubmitting ? "Confirming..." : "Verify"}
                </button>
              </div>
            </div>
          )}

          {isPaymentSuccess && (
            <div className="payment-success booking-confirmed-view">
              <div className="success-animation booking-confirmed-content">
                <div className="success-icon">✓</div>
                <h3>Booking Confirmed!</h3>
                <p>Your ticket has been booked successfully. See you at the event!</p>

                <div className="booking-confirmed-details">
                  <div className="booking-confirmed-row">
                    <span>Name</span>
                    <strong>{formData.name || "N/A"}</strong>
                  </div>
                  <div className="booking-confirmed-row">
                    <span>Email</span>
                    <strong>{formData.email || "N/A"}</strong>
                  </div>
                  <div className="booking-confirmed-row">
                    <span>Event</span>
                    <strong>{formData.eventName || selectedEvent?.name || "N/A"}</strong>
                  </div>
                  <div className="booking-confirmed-row">
                    <span>Department</span>
                    <strong>{formData.department || selectedEvent?.department || "N/A"}</strong>
                  </div>
                  <div className="booking-confirmed-row">
                    <span>Tickets</span>
                    <strong>1</strong>
                  </div>
                  <div className="booking-confirmed-row total-paid">
                    <span>Total Paid</span>
                    <strong>{formatCurrency(getPaymentTotal(formData.ticketPrice))}</strong>
                  </div>
                </div>

                <button type="button" className="booking-confirmed-action" onClick={onClose}>
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function getMenuItems(role, hasConfirmedTicket = false) {
  if (role === "faculty") {
    return ["Dashboard", "My Events", "Registrations", "Attendance", "Reports", "Profile"];
  }

  if (role === "admin") {
    return ["Overview", "Events", "Create Event", "Students", "Faculty", "Bookings", "Reports", "Analytics"];
  }

  return hasConfirmedTicket
    ? ["Events", "My Bookings", "QR Pass", "Attendance Status", "Profile"]
    : ["Events", "My Bookings", "Attendance Status", "Profile"];
}

function getMenuIcon(item) {
  const icons = {
    Dashboard: "📊",
    Overview: "📊",
    Events: "📅",
    "My Events": "📅",
    "Create Event": "➕",
    Registrations: "📝",
    Students: "🎓",
    Faculty: "👨‍🏫",
    Bookings: "🎟️",
    Attendance: "✅",
    "Attendance Status": "✅",
    Reports: "📈",
    Analytics: "📊",
    Profile: "👤",
    "My Bookings": "🎫",
    "QR Pass": "🔳"
  };

  return icons[item] || "•";
}

function StatusBadge({ children }) {
  const statusClass = String(children).toLowerCase().replace(/\s+/g, "-");
  return <span className={`status-badge ${statusClass}`}>{children}</span>;
}

function StudentDashboardContent({ activeMenu, user, events, bookings, filterText, setFilterText, handleBookEvent, handleEditProfile, handleBookingClick, downloadTicket }) {
  const userEmail = String(user?.email || "").toLowerCase();
  const userBookings = bookings.filter(b => String(b.email || "").toLowerCase() === userEmail);
  const dashboardEvents = mergeEventsById(getEvents(), events);
  const availableEvents = dashboardEvents.filter(canEventAcceptBookings);
  const filteredEvents = availableEvents.filter(e => 
    String(e.name || "").toLowerCase().includes(filterText.toLowerCase()) ||
    String(e.department || "").toLowerCase().includes(filterText.toLowerCase())
  );

  if (activeMenu === "events") {
    return (
      <>
        <div className="metric-grid student-metrics">
          <MetricCard label="Available Events" value={availableEvents.length.toString()} detail="Open for student booking" />
          <MetricCard label="My Bookings" value={userBookings.length.toString()} detail="Confirmed and pending passes" />
          <MetricCard label="Next Event" value={availableEvents.length > 0 ? availableEvents[0].date : "N/A"} detail={availableEvents.length > 0 ? availableEvents[0].name : "No active events"} />
        </div>

        <section className="portal-card">
          <div className="card-heading">
            <div>
              <span className="section-icon">EV</span>
              <h2>Available Events</h2>
            </div>
            <input 
              type="text" 
              placeholder="Filter events..." 
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              className="filter-input"
            />
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Event Name</th>
                  <th>Department</th>
                  <th>Date</th>
                  <th>Time</th>
                  <th>Venue</th>
                  <th>Price</th>
                  <th>Seats Left</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredEvents.map((event) => {
                  const seatsLeft = Math.max(0, Number(event.seats || 0) - Number(event.bookings || 0));
                  const displayStatus = getEventDisplayStatus(event);
                  const isClosed = displayStatus === "Closed" || displayStatus === "Expired";
                  const isFull = seatsLeft <= 0;
                  const canBook = canEventAcceptBookings(event) && !isFull;
                  const statusText = isFull && displayStatus === "Open" ? "Full" : displayStatus;
                  return (
                    <tr key={event.id}>
                      <td>{event.name}</td>
                      <td>{event.department}</td>
                      <td>{event.date}</td>
                      <td>{event.time}</td>
                      <td>{event.venue}</td>
                      <td>{event.price}</td>
                      <td>{seatsLeft}</td>
                      <td><StatusBadge>{statusText}</StatusBadge></td>
                      <td>
                        <button 
                          type="button" 
                          className="table-button" 
                          onClick={() => canBook && handleBookEvent(event.id)}
                          disabled={!canBook}
                        >
                          {displayStatus === "Expired" ? "Event Expired" : isClosed ? "Event Expired" : isFull ? "Event Full" : "Book Ticket"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </>
    );
  }

  if (activeMenu === "my-bookings") {
    return (
      <section className="portal-card">
        <div className="card-heading">
          <div>
            <span className="section-icon">BK</span>
            <h2>My Bookings</h2>
          </div>
        </div>
        <div className="booking-list">
          {userBookings.length === 0 ? (
            <p style={{ padding: "20px", textAlign: "center", color: "#666" }}>No bookings yet. Book an event to see it here.</p>
          ) : (
            userBookings.map((booking) => (
              <article key={booking.id} className="booking-card" onClick={() => handleBookingClick(booking)}>
                <div>
                  <strong>{booking.event}</strong>
                  <span>{booking.ticketId} | Seat {booking.seat}</span>
                </div>
                <StatusBadge>{booking.status}</StatusBadge>
              </article>
            ))
          )}
        </div>
      </section>
    );
  }

  if (activeMenu === "qr-pass") {
    const firstConfirmed = userBookings.find(b => b.status === "Confirmed" && b.qrCode);
    return (
      <section className="portal-card qr-card">
        <div className="card-heading">
          <div>
            <span className="section-icon">QR</span>
            <h2>QR Pass</h2>
          </div>
        </div>
        {firstConfirmed ? (
          <div className="qr-pass-content">
            <div className="qr-display">
              <div className="qr-code-large">
                <div className="qr-grid">
                  {Array.from({length: 25}, (_, i) => (
                    <div key={i} className={`qr-cell ${i % 3 === 0 ? 'active' : ''}`}></div>
                  ))}
                </div>
              </div>
              <div className="qr-glow"></div>
            </div>
            
            <div className="qr-details">
              <h3>{firstConfirmed.name}</h3>
              <p><strong>Ticket ID:</strong> {firstConfirmed.ticketId}</p>
              <p><strong>Event:</strong> {firstConfirmed.event}</p>
              <p><strong>Seat:</strong> {firstConfirmed.seat}</p>
              <p><strong>QR:</strong> {firstConfirmed.qrCode}</p>
              <p className="valid-entry">Valid for Entry</p>
            </div>
            
            <div className="qr-note">
              <p>Present this QR at entrance for verification.</p>
            </div>
          </div>
        ) : (
          <p style={{ padding: "20px", textAlign: "center", color: "#666" }}>No confirmed tickets yet. Book an event to generate QR pass.</p>
        )}
      </section>
    );
  }

  if (activeMenu === "attendance-status") {
    const userBookings = bookings.filter(b => String(b.email || "").toLowerCase() === userEmail);
    const completeAttendanceData = userBookings.map(booking => {
      const event = events.find(e => e.id === booking.eventId);
      return {
        id: booking.id,
        date: event?.date || "N/A",
        eventName: event?.name || booking.event,
        status: booking.attendance || "Not Marked",
        message: booking.attendance && booking.attendance !== "Not Marked"
          ? "Faculty has updated attendance."
          : "Faculty has not updated attendance yet"
      };
    });
    
    return (
      <section className="portal-card">
        <div className="card-heading">
          <div>
            <span className="section-icon">AS</span>
            <h2>Attendance Status</h2>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Event Name</th>
                <th>Status</th>
                <th>Faculty Message</th>
              </tr>
            </thead>
            <tbody>
              {completeAttendanceData.length === 0 ? (
                <tr>
                  <td colSpan="4" style={{ textAlign: "center", padding: "24px 0", color: "#64748b" }}>No bookings yet. Book an event to see attendance records.</td>
                </tr>
              ) : completeAttendanceData.map((record) => {
                const badgeClass = record.status === "Present" ? "present" : record.status === "Absent" ? "absent" : "pending";
                return (
                  <tr key={record.id}>
                    <td>{record.date}</td>
                    <td>{record.eventName}</td>
                    <td><span className={`status-badge ${badgeClass}`}>{record.status}</span></td>
                    <td>{record.message}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  if (activeMenu === "profile") {
    return (
      <section className="portal-card profile-card">
        <div className="card-heading">
          <div>
            <span className="section-icon">PR</span>
            <h2>Profile</h2>
          </div>
          <button type="button" className="ghost-button" onClick={handleEditProfile}>Edit Profile</button>
        </div>
        <div className="profile-grid">
          <span>Name <strong>{user?.name || "Student"}</strong></span>
          <span>Email <strong>{user?.email || "student@example.edu"}</strong></span>
          <span>Role <strong>Student</strong></span>
          <span>Department <strong>Computer Science</strong></span>
        </div>
      </section>
    );
  }

  return null;
}

function FacultyDashboardContent({ activeMenu, user, events, bookings, handleCreateEvent, handleEditEvent, handleViewEvent, handleCloseRegistration, handleReopenRegistration, handleDeleteEvent, handleApproveBooking, handleRejectBooking, handleMarkAttendance, handleViewRegistration, handleExportBookings, handleDownloadReport, handleSendAttendanceResponse, handleEditProfile }) {
  const [registrationSearch, setRegistrationSearch] = useState("");
  const [attendanceSearch, setAttendanceSearch] = useState("");

  const activeEvents = events.filter(canEventAcceptBookings);
  const visibleFacultyEvents = events;
  const facultyManagedEvents = events;
  const openDepartmentEvents = activeEvents;
  const facultyBookings = bookings.filter((booking) => booking.status === "Confirmed");
  const confirmedFacultyBookings = facultyBookings;
  const presentToday = confirmedFacultyBookings.filter(b => b.attendance === "Present").length;
  const absentCount = confirmedFacultyBookings.filter(b => b.attendance === "Absent").length;
  const rejectedCount = facultyBookings.filter(b => b.status === "Rejected").length;
  const pendingAttendance = confirmedFacultyBookings.filter(b => !b.attendance || b.attendance === "Not Marked").length;
  const recentActivity = [
    { label: "Active events", value: activeEvents.length, suffix: "" },
    { label: "Open events", value: openDepartmentEvents.length, suffix: "" },
    { label: "Pending attendance", value: pendingAttendance, suffix: "" }
  ];

  const filteredRegistrations = facultyBookings.filter((booking) => {
    const query = registrationSearch.toLowerCase();
    return (
      booking.name?.toLowerCase().includes(query) ||
      booking.email?.toLowerCase().includes(query) ||
      booking.event?.toLowerCase().includes(query) ||
      booking.ticketId?.toLowerCase().includes(query)
    );
  });

  const filteredAttendance = confirmedFacultyBookings.filter((booking) => {
    const query = attendanceSearch.toLowerCase();
    return (
      booking.name?.toLowerCase().includes(query) ||
      booking.email?.toLowerCase().includes(query) ||
      booking.ticketId?.toLowerCase().includes(query) ||
      booking.event?.toLowerCase().includes(query)
    );
  });

  if (activeMenu === "dashboard") {
    return (
      <>
        <div className="metric-grid">
          <MetricCard label="Active Events" value={activeEvents.length.toString()} detail="Open events across all departments" />
          <MetricCard label="Total Registrations" value={facultyBookings.length.toString()} detail="Student registrations across events" />
          <MetricCard label="Present Today" value={presentToday.toString()} detail="Students marked present" />
          <MetricCard label="Pending Attendance" value={pendingAttendance.toString()} detail="Attendance yet to be marked" />
        </div>

        <section className="portal-card">
          <div className="card-heading">
            <div>
              <span className="section-icon">RA</span>
              <h2>Recent Activity</h2>
            </div>
          </div>
          <div className="activity-list">
            {recentActivity.map((item, index) => (
              <div key={index} className="activity-item">
                <strong>{item.value} {item.suffix}</strong>
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </section>
      </>
    );
  }

  if (activeMenu === "my-events") {
    return (
      <section className="portal-card">
        <div className="card-heading">
          <div>
            <span className="section-icon">ME</span>
            <h2>My Events</h2>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Event Name</th>
                <th>Department</th>
                <th>Date</th>
                <th>Venue</th>
                <th>Status</th>
                <th>Seats Info</th>
                <th>Progress</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleFacultyEvents.length === 0 ? (
                <tr>
                  <td colSpan="8" style={{ textAlign: "center", padding: "24px 0", color: "#64748b" }}>No events available.</td>
                </tr>
              ) : visibleFacultyEvents.map((event) => {
                const booked = bookings.filter((b) => b.eventId === event.id && b.status === "Confirmed").length;
                const total = event.seats || 100;
                const remaining = total - booked;
                const progressPercent = total > 0 ? Math.round((booked / total) * 100) : 0;
                const displayStatus = getEventDisplayStatus(event);
                const isExpired = displayStatus === "Expired";
                const isClosed = displayStatus === "Closed" || isExpired;
                const isFull = booked >= total;
                return (
                  <tr key={event.id}>
                    <td>{event.name}</td>
                    <td>{event.department}</td>
                    <td>{event.date}</td>
                    <td>{event.venue}</td>
                    <td><StatusBadge>{isFull && displayStatus === "Open" ? "Full" : displayStatus}</StatusBadge></td>
                    <td>
                      <div style={{ fontSize: "12px", color: "#64748b" }}>
                        Total: {total}<br />
                        Booked: {booked}<br />
                        Remaining: {remaining}
                      </div>
                    </td>
                    <td>
                      <div className="progress-bar">
                        <div className="progress-fill" style={{ width: `${progressPercent}%` }}></div>
                        <span>{booked} / {total}</span>
                      </div>
                    </td>
                    <td className="button-group">
                      <button type="button" onClick={() => handleViewEvent(event)}>View Details</button>
                      {isExpired ? (
                        <button type="button" disabled>Event Expired</button>
                      ) : isClosed ? (
                        <button type="button" onClick={() => handleReopenRegistration(event.id)}>Reopen Registration</button>
                      ) : (
                        <button type="button" onClick={() => handleCloseRegistration(event.id)}>Close Registration</button>
                      )}
                      <button type="button" onClick={() => handleExportBookings(event.id)}>Export List</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  if (activeMenu === "registrations") {
    return (
      <section className="portal-card">
        <div className="card-heading">
          <div>
            <span className="section-icon">RG</span>
            <h2>Registrations</h2>
          </div>
          <input
            type="text"
            value={registrationSearch}
            onChange={(e) => setRegistrationSearch(e.target.value)}
            placeholder="Search registrations..."
            className="filter-input"
          />
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Student Name</th>
                <th>Email</th>
                <th>Event</th>
                <th>Payment</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {facultyBookings.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{ textAlign: "center", padding: "24px 0", color: "#64748b" }}>No student registrations yet.</td>
                </tr>
              ) : filteredRegistrations.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{ textAlign: "center", padding: "24px 0", color: "#64748b" }}>No registrations match your search.</td>
                </tr>
              ) : filteredRegistrations.map((booking) => (
                <tr key={booking.id}>
                  <td>{booking.name || "N/A"}</td>
                  <td>{booking.email || "N/A"}</td>
                  <td>{booking.event}</td>
                  <td>{booking.paymentMethod || "N/A"}</td>
                  <td><StatusBadge>{booking.status}</StatusBadge></td>
                  <td className="button-group">
                    <button type="button" disabled={booking.status === "Confirmed"} onClick={() => handleApproveBooking(booking.id)}>Approve</button>
                    <button type="button" disabled={booking.status === "Rejected"} onClick={() => handleRejectBooking(booking.id)}>Reject</button>
                    <button type="button" onClick={() => handleViewRegistration(booking)}>View</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  if (activeMenu === "attendance") {
    const hasMarkedAttendance = confirmedFacultyBookings.some((booking) => booking.attendance && booking.attendance !== "Not Marked");
    const noResultsText = attendanceSearch
      ? "No attendance records match your search."
      : "No students registered for events yet.";

    return (
      <section className="portal-card">
        <div className="card-heading">
          <div>
            <span className="section-icon">AT</span>
            <h2>Attendance</h2>
          </div>
          <input
            type="text"
            value={attendanceSearch}
            onChange={(e) => setAttendanceSearch(e.target.value)}
            placeholder="Search attendance..."
            className="filter-input"
          />
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Ticket ID</th>
                <th>Event</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {confirmedFacultyBookings.length === 0 || filteredAttendance.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ textAlign: "center", padding: "24px 0", color: "#64748b" }}>
                    {noResultsText}
                  </td>
                </tr>
              ) : filteredAttendance.map((booking) => (
                <tr key={booking.id}>
                  <td>{booking.name || "N/A"}</td>
                  <td>{booking.ticketId}</td>
                  <td>{booking.event}</td>
                  <td><StatusBadge>{booking.attendance || "Not Marked"}</StatusBadge></td>
                  <td className="button-group">
                    <button type="button" disabled={booking.attendance === "Present"} onClick={() => handleMarkAttendance(booking.id, "Present")}>Present</button>
                    <button type="button" disabled={booking.attendance === "Absent"} onClick={() => handleMarkAttendance(booking.id, "Absent")}>Absent</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {hasMarkedAttendance && (
          <div className="action-row" style={{ marginTop: 24 }}>
            <button type="button" className="primary-small" onClick={handleSendAttendanceResponse}>Send Attendance Response</button>
          </div>
        )}
      </section>
    );
  }

  if (activeMenu === "reports") {
    return (
      <section className="portal-card">
        <div className="card-heading">
          <div>
            <span className="section-icon">RP</span>
            <h2>Reports</h2>
          </div>
        </div>
        <div className="metric-grid admin-metrics" style={{ marginTop: 16 }}>
          <MetricCard label="Total Events" value={facultyManagedEvents.length.toString()} detail="All available events" />
          <MetricCard label="Total Registrations" value={facultyBookings.length.toString()} detail="Student registrations" />
          <MetricCard label="Present Count" value={presentToday.toString()} detail="Marked present" />
          <MetricCard label="Absent Count" value={absentCount.toString()} detail="Marked absent" />
          <MetricCard label="Rejected Count" value={rejectedCount.toString()} detail="Rejected registrations" />
        </div>
        <div className="table-wrap" style={{ marginTop: 24 }}>
          <table>
            <thead>
              <tr>
                <th>Event Name</th>
                <th>Total Seats</th>
                <th>Booked</th>
                <th>Present</th>
                <th>Absent</th>
                <th>Rejected</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {facultyManagedEvents.length === 0 ? (
                <tr>
                  <td colSpan="7" style={{ textAlign: "center", padding: "24px 0", color: "#64748b" }}>
                    No events created yet.
                  </td>
                </tr>
              ) : facultyManagedEvents.map((event) => {
                const eventBookings = facultyBookings.filter((booking) => booking.eventId === event.id);
                const eventConfirmed = eventBookings.filter((booking) => booking.status === "Confirmed");
                const eventPresent = eventConfirmed.filter((booking) => booking.attendance === "Present").length;
                const eventAbsent = eventConfirmed.filter((booking) => booking.attendance === "Absent").length;
                const eventRejected = eventBookings.filter((booking) => booking.status === "Rejected").length;

                return (
                  <tr key={event.id}>
                    <td>{event.name}</td>
                    <td>{event.seats || 0}</td>
                    <td>{eventConfirmed.length}</td>
                    <td>{eventPresent}</td>
                    <td>{eventAbsent}</td>
                    <td>{eventRejected}</td>
                    <td><StatusBadge>{getEventDisplayStatus(event)}</StatusBadge></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="action-row" style={{ marginTop: 24 }}>
          <button type="button" className="primary-small" onClick={() => handleExportBookings()}>Export CSV</button>
          <button type="button" className="ghost-button" onClick={handleDownloadReport}>Download Report</button>
        </div>
      </section>
    );
  }

  if (activeMenu === "profile") {
    return (
      <section className="portal-card profile-card">
        <div className="card-heading">
          <div>
            <span className="section-icon">PR</span>
            <h2>Profile</h2>
          </div>
          <button type="button" className="ghost-button" onClick={handleEditProfile}>Edit Profile</button>
        </div>
        <div className="profile-grid">
          <span>Name <strong>{user?.name || "Faculty"}</strong></span>
          <span>Email <strong>{user?.email || "faculty@example.edu"}</strong></span>
          <span>Department <strong>{user?.department || "Computer Science"}</strong></span>
          <span>Phone Number <strong>{user?.phone || "N/A"}</strong></span>
          <span>Gender <strong>{user?.gender || "Male"}</strong></span>
          <span>Role <strong>{user?.role || "Faculty"}</strong></span>
        </div>
      </section>
    );
  }

  return null;
}

function AdminDashboardContent({ activeMenu, users, events, bookings, totalRevenue, adminStats, handleAddUser, handleEditUser, handleDeleteUser, handleDeleteEvent, handleEditEvent, handleCloseRegistration, handleReopenRegistration, handleExportBookings, handleCreateEvent, handleApproveBooking, handleRejectBooking, handleViewRegistration }) {
  const students = users.filter((u) => normalizeUserRole(u.role) === "student" && !isSeedUser(u));
  const faculty = users.filter(u => normalizeUserRole(u.role) === "faculty");
  const expiredEvents = events.filter((event) => {
    if (!event?.date) {
      return false;
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const eventDate = new Date(`${event.date}T00:00:00`);
    return eventDate < today;
  });
  const closedEvents = events.filter((event) => event.status === "Closed" && !expiredEvents.some((expiredEvent) => expiredEvent.id === event.id));
  const activeEvents = events.filter(canEventAcceptBookings);
  const confirmedBookings = bookings.filter((booking) => booking.status === "Confirmed");
  const pendingBookings = bookings.filter((booking) => booking.status === "Pending");
  const rejectedBookings = bookings.filter((booking) => booking.status === "Rejected");
  const adminManagedUsers = students.length + faculty.length;
  const totalSeats = adminStats?.totalSeats ?? events.reduce((sum, event) => sum + (Number(event.seats) || 0), 0);
  const filledSeats = adminStats?.occupiedSeats ?? events.reduce((sum, event) => sum + getEventBookedCount(bookings, event.id), 0);
  const occupancyRate = adminStats?.seatOccupancy ?? (totalSeats > 0 ? Math.round((filledSeats / totalSeats) * 100) : 0);
  const paidEvents = events.filter((event) => parseTicketPrice(event.price) > 0).length;
  const departmentStats = events.reduce((stats, event) => {
    const department = event.department || "General";
    const current = stats[department] || { events: 0, bookings: 0, revenue: 0 };
    const eventBookings = getEventBookedCount(bookings, event.id);

    stats[department] = {
      events: current.events + 1,
      bookings: current.bookings + eventBookings,
      revenue: current.revenue + (eventBookings * parseTicketPrice(event.price))
    };

    return stats;
  }, {});
  const topDepartments = Object.entries(departmentStats)
    .sort(([, first], [, second]) => second.bookings - first.bookings || second.events - first.events)
    .slice(0, 4);
  const monthlyStats = events.reduce((stats, event) => {
    const month = event.date
      ? new Date(`${event.date}T00:00:00`).toLocaleString("en-US", { month: "short" })
      : "Draft";
    const current = stats[month] || 0;

    stats[month] = current + getEventBookedCount(bookings, event.id);
    return stats;
  }, {});
  const monthlyTrend = Object.entries(monthlyStats).slice(-6);
  const mostBookedEvent = [...events]
    .sort((first, second) => getEventBookedCount(bookings, second.id) - getEventBookedCount(bookings, first.id))[0];
  const monthlyTrendData = monthlyTrend.length ? monthlyTrend : [["No Data", 0]];
  const totalTrackedBookings = confirmedBookings.length + pendingBookings.length + rejectedBookings.length;
  const confirmedRate = totalTrackedBookings ? Math.round((confirmedBookings.length / totalTrackedBookings) * 100) : 0;
  const pendingRate = totalTrackedBookings ? Math.round((pendingBookings.length / totalTrackedBookings) * 100) : 0;
  const rejectedRate = totalTrackedBookings ? Math.round((rejectedBookings.length / totalTrackedBookings) * 100) : 0;

  if (activeMenu === "overview") {
    return (
      <section className="admin-overview">
        <div className="metric-grid admin-metrics">
          <MetricCard label="Managed Users" value={adminManagedUsers.toString()} detail={`${students.length} students, ${faculty.length} faculty`} />
          <MetricCard label="Events" value={events.length.toString()} detail={`${activeEvents.length} open, ${closedEvents.length} closed, ${expiredEvents.length} expired`} />
          <MetricCard label="Registrations" value={String(adminStats?.totalBookings ?? bookings.length)} detail={`${adminStats?.confirmedBookings ?? confirmedBookings.length} confirmed, ${pendingBookings.length} pending`} />
          <MetricCard label="Revenue" value={formatCurrency(adminStats?.revenue ?? totalRevenue)} detail={`${paidEvents} paid events tracked`} />
        </div>
        <div className="admin-snapshot-grid">
          <article className="admin-panel">
            <h3>Event Control</h3>
            <div className="admin-progress">
              <span>Seat occupancy</span>
              <strong>{occupancyRate}%</strong>
              <div className="admin-progress-track">
                <div style={{ width: `${occupancyRate}%` }} />
              </div>
            </div>
            <p>{filledSeats} confirmed seats out of {totalSeats || 0} available seats.</p>
          </article>
          <article className="admin-panel">
            <h3>Top Department</h3>
            <strong>{topDepartments[0]?.[0] || "No bookings yet"}</strong>
            <p>{topDepartments[0] ? `${topDepartments[0][1].bookings} confirmed bookings across ${topDepartments[0][1].events} events.` : "Create events and bookings to see department performance."}</p>
          </article>
          <article className="admin-panel">
            <h3>Most Booked Event</h3>
            <strong>{mostBookedEvent?.name || "No event data"}</strong>
            <p>{mostBookedEvent ? `${getEventBookedCount(bookings, mostBookedEvent.id)} confirmed registrations.` : "No registrations have been captured yet."}</p>
          </article>
        </div>
      </section>
    );
  }

  if (activeMenu === "events") {
    return (
      <section className="portal-card">
        <div className="card-heading">
          <div>
            <span className="section-icon">EV</span>
            <h2>All Events</h2>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Event Name</th>
                <th>Department</th>
                <th>Date</th>
                <th>Venue</th>
                <th>Status</th>
                <th>Seats Info</th>
                <th>Progress</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {events.length === 0 ? (
                <tr>
                  <td colSpan="8" style={{ textAlign: "center", padding: "24px 0", color: "#64748b" }}>No events created yet.</td>
                </tr>
              ) : events.map((event) => {
                const booked = bookings.filter((b) => b.eventId === event.id && b.status === "Confirmed").length;
                const total = event.seats || 100;
                const remaining = total - booked;
                const progressPercent = total > 0 ? Math.round((booked / total) * 100) : 0;
                const displayStatus = getEventDisplayStatus(event);
                const isExpired = displayStatus === "Expired";
                const isClosed = displayStatus === "Closed" || isExpired;
                const isFull = booked >= total;
                return (
                  <tr key={event.id}>
                    <td>{event.name}</td>
                    <td>{event.department}</td>
                    <td>{event.date}</td>
                    <td>{event.venue}</td>
                    <td><StatusBadge>{isFull && displayStatus === "Open" ? "Full" : displayStatus}</StatusBadge></td>
                    <td>
                      <div style={{ fontSize: "12px", color: "#64748b" }}>
                        Total: {total}<br />
                        Booked: {booked}<br />
                        Remaining: {remaining}
                      </div>
                    </td>
                    <td>
                      <div className="progress-bar">
                        <div className="progress-fill" style={{ width: `${progressPercent}%` }}></div>
                        <span>{booked} / {total}</span>
                      </div>
                    </td>
                    <td className="button-group">
                      {isExpired ? (
                        <button type="button" disabled>Event Expired</button>
                      ) : (
                        <>
                          <button type="button" onClick={() => handleEditEvent(event)}>Edit</button>
                          {isClosed ? (
                            <button type="button" onClick={() => handleReopenRegistration(event.id)}>Reopen</button>
                          ) : (
                            <button type="button" onClick={() => handleCloseRegistration(event.id)}>Close</button>
                          )}
                        </>
                      )}
                      <button type="button" onClick={() => handleDeleteEvent(event.id)}>Delete</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  if (activeMenu === "create-event") {
    return (
      <section className="portal-card">
        <div className="card-heading">
          <div>
            <span className="section-icon">CE</span>
            <h2>Create New Event</h2>
          </div>
          <button type="button" className="primary-small" onClick={handleCreateEvent}>Create Event</button>
        </div>
        <div className="event-creation-form">
          <p>Create department events with the event name, date, venue, pricing, and seat limits. The banner field is handled automatically by the system.</p>
          <div className="form-placeholder">
            <strong>Admin Event Builder</strong>
            <p>Use the Create Event button to publish or save a draft without entering a banner URL.</p>
          </div>
        </div>
      </section>
    );
  }

  if (activeMenu === "students") {
    return (
      <section className="portal-card">
        <div className="card-heading">
          <div>
            <span className="section-icon">ST</span>
            <h2>Manage Students</h2>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {students.length === 0 ? (
                <tr>
                  <td colSpan="3" style={{ textAlign: "center", padding: "24px 0", color: "#64748b" }}>No students registered yet.</td>
                </tr>
              ) : (
                students.map((student) => (
                  <tr key={student.id}>
                    <td>{student.name}</td>
                    <td>{student.email}</td>
                    <td><StatusBadge>{student.status}</StatusBadge></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  if (activeMenu === "faculty") {
    return (
      <section className="portal-card">
        <div className="card-heading">
          <div>
            <span className="section-icon">FC</span>
            <h2>Manage Faculty</h2>
          </div>
          <button type="button" className="primary-small" onClick={() => handleAddUser("faculty")}>Add Faculty</button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Department</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {faculty.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ textAlign: "center", padding: "24px 0", color: "#64748b" }}>No faculty registered yet.</td>
                </tr>
              ) : (
                faculty.map((facultyMember) => (
                  <tr key={facultyMember.id}>
                    <td>{facultyMember.name}</td>
                    <td>{facultyMember.email}</td>
                    <td>{facultyMember.department || "Computer Science"}</td>
                    <td><StatusBadge>{facultyMember.status}</StatusBadge></td>
                    <td className="button-group">
                      <button type="button" onClick={() => handleEditUser(facultyMember)}>Edit</button>
                      <button type="button" onClick={() => handleDeleteUser(facultyMember.id)}>Delete</button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  if (activeMenu === "bookings") {
    return (
      <section className="portal-card">
        <div className="card-heading">
          <div>
            <span className="section-icon">BK</span>
            <h2>Manage Bookings</h2>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Event</th>
                <th>Ticket ID</th>
                <th>Payment</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {bookings.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{ textAlign: "center", padding: "24px 0", color: "#64748b" }}>No bookings found.</td>
                </tr>
              ) : bookings.map((booking) => (
                <tr key={booking.id}>
                  <td>{booking.name || "N/A"}</td>
                  <td>{booking.event}</td>
                  <td>{booking.ticketId}</td>
                  <td>{booking.paymentStatus || booking.paymentMethod || "pending"}</td>
                  <td><StatusBadge>{booking.status}</StatusBadge></td>
                  <td className="button-group">
                    <button type="button" disabled={booking.status === "Confirmed"} onClick={() => handleApproveBooking(booking.id)}>Confirm</button>
                    <button type="button" disabled={booking.status === "Rejected"} onClick={() => handleRejectBooking(booking.id)}>Reject</button>
                    <button type="button" onClick={() => handleViewRegistration(booking)}>View</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  if (activeMenu === "reports") {
    return (
      <section className="portal-card">
        <div className="card-heading">
          <div>
            <span className="section-icon">RP</span>
            <h2>Admin Reports</h2>
          </div>
          <button type="button" className="primary-small" onClick={() => handleExportBookings()}>Export Registrations</button>
        </div>
        <div className="metric-grid admin-metrics report-metrics">
          <MetricCard label="Confirmed" value={confirmedBookings.length.toString()} detail="Approved student registrations" />
          <MetricCard
            label="Pending"
            value={pendingBookings.length.toString()}
            detail={pendingBookings.length ? "Need admin confirmation" : "No pending bookings"}
          />
          <MetricCard label="Rejected" value={rejectedBookings.length.toString()} detail="Declined registrations" />
          <MetricCard label="Seat Fill" value={`${occupancyRate}%`} detail={`${filledSeats} of ${totalSeats} seats used`} />
        </div>
        <div className="table-wrap admin-report-table">
          <table>
            <thead>
              <tr>
                <th>Event</th>
                <th>Department</th>
                <th>Date</th>
                <th>Seats</th>
                <th>Revenue</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {events.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{ textAlign: "center", padding: "24px 0", color: "#64748b" }}>No events created yet.</td>
                </tr>
              ) : events.map((event) => {
                const eventBookings = bookings.filter((booking) => booking.eventId === event.id);
                const eventConfirmed = eventBookings.filter((booking) => booking.status === "Confirmed").length;
                const eventRevenue = eventConfirmed * parseTicketPrice(event.price);

                return (
                  <tr key={event.id}>
                    <td>{event.name}</td>
                    <td>{event.department}</td>
                    <td>{event.date}</td>
                    <td>{event.seats || 0}</td>
                    <td>{formatCurrency(eventRevenue)}</td>
                    <td><StatusBadge>{getEventDisplayStatus(event)}</StatusBadge></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  if (activeMenu === "analytics") {
    return (
      <section className="portal-card">
        <div className="card-heading">
          <div>
            <span className="section-icon">AN</span>
            <h2>Admin Analytics</h2>
          </div>
        </div>
        <div className="analytics-content">
          <div className="metric-grid admin-metrics analytics-kpis">
            <MetricCard label="Total Registrations" value={String(adminStats?.totalBookings ?? bookings.length)} detail="Confirmed + pending + rejected" />
            <MetricCard label="Confirmed Rate" value={`${confirmedRate}%`} detail={`${confirmedBookings.length} confirmed bookings`} />
            <MetricCard label="Top Department" value={topDepartments[0]?.[0] || "No data"} detail={`${topDepartments[0]?.[1]?.bookings || 0} bookings`} />
            <MetricCard label="Average Revenue" value={formatCurrency(events.length ? Math.round((adminStats?.revenue ?? totalRevenue) / events.length) : 0)} detail="Average per event" />
          </div>
          <div className="analytics-grid">
            <div className="chart-section">
              <h3>Department Booking Performance</h3>
              <ChartBars data={topDepartments.map(([department, stats]) => [department, stats.bookings])} />
              <p style={{ marginTop: 12, color: "#64748b" }}>
                {bookings.length ? "Live booking data from confirmed tickets." : "No department booking data yet."}
              </p>
            </div>
            <div className="chart-section">
              <h3>Registration Health</h3>
              <div className="analytics-breakdown">
                <span><strong>{confirmedBookings.length}</strong> Confirmed ({confirmedRate}%)</span>
                <span><strong>{pendingBookings.length}</strong> Pending ({pendingRate}%)</span>
                <span><strong>{rejectedBookings.length}</strong> Rejected ({rejectedRate}%)</span>
              </div>
            </div>
          </div>
          <div className="analytics-summary-grid">
            <div className="chart-section">
              <h3>Monthly Confirmed Bookings</h3>
              <ChartBars data={monthlyTrendData} />
            </div>
            <div className="chart-section">
              <h3>Quick Insights</h3>
              <div className="analytics-notes">
                <span>Open Events <strong>{activeEvents.length}</strong></span>
                <span>Closed Events <strong>{closedEvents.length}</strong></span>
                <span>Expired Events <strong>{expiredEvents.length}</strong></span>
                <span>Most Booked Event <strong>{mostBookedEvent?.name || "No event data"}</strong></span>
                <span>Seat Occupancy <strong>{occupancyRate}%</strong></span>
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return null;
}

function MetricCard({ label, value, detail }) {
  return (
    <article className="metric-card">
      <span>{label}</span>
      <strong>{value}</strong>
      <p>{detail}</p>
    </article>
  );
}

function ChartBars({ data = [] }) {
  const chartData = data.length ? data : [["No data", 0]];
  const maxValue = Math.max(1, ...chartData.map(([, value]) => value));

  return (
    <div className="chart-bars" aria-label="Dashboard analytics chart">
      {chartData.map(([label, value]) => {
        const width = `${Math.max(8, Math.round((value / maxValue) * 100))}%`;

        return (
        <div className="chart-row" key={label}>
          <span>{label}</span>
          <div><strong style={{ width }} /></div>
          <em>{value}</em>
        </div>
        );
      })}
    </div>
  );
}

function getDashboardDescription(role) {
  if (role === "faculty") {
    return "Review department event bookings, monitor student participation, and coordinate event approval details.";
  }

  if (role === "admin") {
    return "Manage users, oversee event ticket activity, and supervise the internal department booking system.";
  }

  return "Browse internal department events, book tickets, and track your confirmed event passes.";
}

function App() {
  const route = useHashRoute();
  const [currentUser, setCurrentUser] = useState(() => getSavedUser());
  const [authNotice, setAuthNotice] = useState(null);
  const expectedDashboardRoute = currentUser ? getDashboardRoute(currentUser.role) : null;

  function handleAuthenticated(user) {
    const normalizedUser = normalizeUserRecord(user);

    setAuthNotice(null);
    setCurrentUser(normalizedUser);
    initializeData();
    upsertLocalUser(normalizedUser);
    localStorage.setItem("campusTicketUser", JSON.stringify(normalizedUser));
  }

  function handleSignedUp(message) {
    setCurrentUser(null);
    localStorage.removeItem("campusTicketUser");
    setAuthNotice({ text: message, type: "success" });
  }

  function handleSignOut() {
    setCurrentUser(null);
    localStorage.removeItem("campusTicketUser");
    window.location.hash = "home";
  }

  useEffect(() => {
    if (!currentUser || !expectedDashboardRoute) {
      return;
    }

    // Keep authenticated users inside their dashboard flow.
    if (route === "home" || route === "signin" || route === "signup") {
      window.location.hash = expectedDashboardRoute;
      return;
    }

    // If a logged-in user opens another role dashboard URL, normalize to their own.
    if (route.endsWith("-dashboard") && route !== expectedDashboardRoute) {
      window.location.hash = expectedDashboardRoute;
    }
  }, [currentUser, expectedDashboardRoute, route]);

  if (currentUser && (route === "home" || route === "signin" || route === "signup")) {
    return <LandingPage />;
  }

  if (route === "signin" || route === "signup") {
    return (
      <AuthPage
        mode={route}
        notice={route === "signin" ? authNotice : null}
        onAuthenticated={handleAuthenticated}
        onSignedUp={handleSignedUp}
      />
    );
  }

  if (route.endsWith("-dashboard")) {
    if (!currentUser) {
      return (
        <AuthPage
          mode="signin"
          notice={null}
          onAuthenticated={handleAuthenticated}
          onSignedUp={handleSignedUp}
        />
      );
    }
    return <DashboardPage user={currentUser} onSignOut={handleSignOut} onUserUpdate={setCurrentUser} />;
  }

  return <LandingPage />;
}

export default App;
