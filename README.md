# Krikbuzz Live 🏏

**Every Ball. Every Moment.**

Krikbuzz Live is a full-stack live cricket application that provides real-time match updates, ball-by-ball commentary, fan interaction, predictions, leaderboards and AI-powered match insights.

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
│
├── frontend/
│   └── src/
│       ├── assets/
│       ├── App.jsx
│       ├── App.css
│       ├── index.css
│       └── main.jsx
│
├── backend/
│   ├── middleware/
│   │   ├── adminMiddleware.js
│   │   └── authMiddleware.js
│   │
│   ├── models/
│   │   ├── Ball.js
│   │   ├── Chat.js
│   │   ├── Match.js
│   │   ├── Prediction.js
│   │   └── User.js
│   │
│   ├── routes/
│   │   ├── askRoutes.js
│   │   ├── authRoutes.js
│   │   ├── chatRoutes.js
│   │   ├── matchRoutes.js
│   │   └── predictionRoutes.js
│   │
│   ├── services/
│   │   ├── askMatchService.js
│   │   ├── commentaryService.js
│   │   ├── geminiService.js
│   │   ├── liveMatchService.js
│   │   └── predictionService.js
│   │
│   └── server.js
│
└── README.md
```

## Prerequisites

Install the following:

- Node.js
- npm
- MongoDB Atlas account or a MongoDB instance
- Google Gemini API key

## Installation and Setup

### 1. Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd KrikbuzzLive
```

### 2. Install frontend dependencies

```bash
cd frontend
npm install
```

### 3. Install backend dependencies

Open another terminal:

```bash
cd backend
npm install
```

### 4. Configure environment variables

Create a `.env` file inside the `backend` directory.

Add the environment variables required by your backend configuration:

```env
PORT=5000
MONGODB_URI=YOUR_MONGODB_CONNECTION_STRING
JWT_SECRET=YOUR_JWT_SECRET
GEMINI_API_KEY=YOUR_GEMINI_API_KEY
```

Use the exact variable names expected by your existing backend code.

**Important:** Never commit `.env` files, API keys, database credentials or JWT secrets to GitHub.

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

Open the Vite development URL:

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

Build the frontend:

```bash
cd frontend
npm run build
```

The production files are generated in:

```text
frontend/dist/
```

## Future Improvements

- Redis Pub/Sub for horizontal WebSocket scaling.
- AI-generated innings summaries.
- Push notifications for important match events.
- Progressive Web App support.
- Offline scorecard access.

## Author

**Krikbuzz Live**

A full-stack cricket application focused on real-time match experiences, fan engagement and AI-powered insights.