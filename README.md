# Krikbuzz Live 🏏

**Every Ball. Every Moment.**

Krikbuzz Live is a full-stack live cricket application that provides real-time match updates, ball-by-ball commentary, fan interaction, predictions, leaderboards and AI-powered match insights.

## 🚀 Live Demo

**[Click here to use Krikbuzz Live](https://krikbuzz-live-seven-neon.vercel.app)**

Backend API: https://krikbuzz-live-api-kil3.onrender.com

## Features

### 1. Authentication and Role Management
- Fan and admin registration/login.
- Role-based access control.
- Protected admin operations.

### 2. Live Cricket Scoreboard
- Ball-by-ball match updates.
- Runs, wickets, overs and run rate.
- Delivery history stored in MongoDB.
- Legal-ball-based over calculations.

### 3. Real-Time Updates
- WebSocket-based live score broadcasting.
- Automatic client reconnection.
- Missed delivery replay using sequence numbers.
- Automatically starts or resumes the demo match when the backend starts.
- Live demo match available without admin intervention.

### 4. Predictions and Leaderboard
- Predict runs for the next over.
- Prediction buckets: 0–5, 6–10 and 11+.
- One prediction per fan per over.
- Scoring system for exact and adjacent predictions.
- Live leaderboard.

### 5. Live Fan Chat
- Real-time match-based chat.
- Message rate limiting.
- AI-assisted message moderation.
- Abusive messages are rejected.

### 6. Ask Match AI
- Ask questions about match statistics.
- Uses stored match and ball data for supported factual answers.
- Avoids inventing unavailable statistics.

### 7. AI Commentary
- One-line commentary generated from delivery information.
- Commentary generation runs asynchronously to avoid blocking live score updates.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite, JavaScript, CSS |
| Backend | Node.js, Express.js |
| Database | MongoDB Atlas, Mongoose |
| Real-time communication | WebSocket (`ws`) |
| AI integration | Google Gemini API |
| Security | Helmet, CORS, JWT, bcrypt |
| Development | Nodemon, Git, GitHub |

## Project Structure

```text
KrikbuzzLive/
├── frontend/
│   └── src/
│       ├── assets/
│       ├── App.jsx
│       ├── App.css
│       ├── index.css
│       └── main.jsx
├── backend/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── services/
│   └── server.js
├── .gitignore
└── README.md
```

## Prerequisites

- Node.js
- npm
- MongoDB Atlas account or MongoDB instance
- Google Gemini API key

## Installation and Setup

### 1. Clone the repository

```bash
git clone https://github.com/andelikhitha/krikbuzz-live.git
cd krikbuzz-live
```

### 2. Install frontend dependencies

```bash
cd frontend
npm install
```

### 3. Install backend dependencies

Open another terminal from the project root:

```bash
cd backend
npm install
```

### 4. Configure environment variables

Create a `.env` file inside the `backend` directory.

Add your private credentials:

```env
PORT=5000
CLIENT_URL=http://localhost:5173
JWT_SECRET=YOUR_NEW_RANDOM_SECRET
MONGODB_URI=YOUR_MONGODB_CONNECTION_STRING
GEMINI_API_KEY=YOUR_GEMINI_API_KEY

```

Replace the placeholders with your newly generated credentials.

**Security:** Never upload `.env` files, API keys, database passwords or JWT secrets to GitHub. The root `.gitignore` excludes environment files.

### 5. Start the backend

```bash
cd backend
npm run dev
```

Backend URL:

```text
http://localhost:5000
```

WebSocket endpoint:

```text
ws://localhost:5000/ws
```

### 6. Start the frontend

Open another terminal:

```bash
cd frontend
npm run dev
```

Open the application:

```text
http://localhost:5173
```

## Application Testing

The following checks have been performed during development:

- User registration and login.
- Fan and admin role restrictions.
- Live scoreboard updates.
- WebSocket reconnection and missed-ball replay.
- Prediction submission and duplicate prevention.
- Leaderboard display.
- Real-time chat and moderation.
- Ask Match AI factual questions.
- AI commentary without delaying score updates.
- Mobile responsive navigation.
- Frontend production build.
- Backend JavaScript syntax checks.

## Production Build

```bash
cd frontend
npm run build
```

Production files are generated in:

```text
frontend/dist/
```

## Future Improvements

- Redis Pub/Sub for horizontal WebSocket scaling.
- AI-generated innings summaries.
- Push notifications for important match events.
- Progressive Web App support.
- Offline scorecard access.

## Repository

[https://github.com/andelikhitha/krikbuzz-live](https://github.com/andelikhitha/krikbuzz-live)

## Author

**Ande Likhitha**

A full-stack cricket application focused on real-time match experiences, fan engagement and AI-powered insights.
