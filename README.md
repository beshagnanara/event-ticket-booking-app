# CampusTicketPro

CampusTicketPro is a professional full-stack starter for managing campus support tickets. It uses a React frontend, Node.js Express backend, and MySQL database.

## Project Structure

```text
CampusTicketPro/
  backend/
    src/
      config/
      controllers/
      models/
      routes/
      app.js
      server.js
    .env.example
    package.json
  database/
    schema.sql
  frontend/
    src/
      App.jsx
      main.jsx
      styles.css
    index.html
    package.json
  package.json
```

## Setup

1. Install dependencies:

```bash
npm run install:all
```

2. Create the MySQL database:

```bash
mysql -u root -p < database/schema.sql
```

3. Configure the backend environment:

```bash
cp backend/.env.example backend/.env
```

Update `backend/.env` with your MySQL credentials.

4. Start both apps:

```bash
npm run dev
```

The frontend runs on `http://localhost:5173` and the backend runs on `http://localhost:5000`.
