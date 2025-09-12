# 🏥 Medical Appointment ChatBot App

A modern, AI-powered medical appointment booking system built with React, TypeScript, and Node.js. Features include intelligent conversation handling, calendar integration, real-time status monitoring, and a beautiful responsive UI.

## ✨ Features

- **🤖 AI-Powered Chat**: Smart appointment booking using Google's Gemini AI
- **📅 Calendar Integration**: Visual calendar with appointment management
- **🌐 Real-time Status**: Online/offline detection with proper connection monitoring
- **📱 Responsive Design**: Beautiful UI that works on all devices
- **⚡ Fast Performance**: Optimized with retry logic and error handling
- **🔒 Secure**: Environment-based configuration and input validation
- **♿ Accessible**: Keyboard navigation and screen reader support

## � Quick Start

### Prerequisites

- Node.js 18+
- npm or yarn
- Google Cloud Account (for Calendar API)
- Google AI Studio Account (for Gemini API)

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd ChatBot-App
   ```

2. **Install all dependencies**
   ```bash
   npm run install:all
   ```

3. **Set up environment variables**
   
   **Backend (.env):**
   ```bash
   cd backend
   cp .env.example .env
   # Edit .env with your API keys
   ```
   
   **Frontend (.env):**
   ```bash
   cd ../frontend
   cp .env.example .env
   # Edit if needed (default backend URL is http://localhost:3002)
   ```

4. **Configure Google Services**
   - Create a Google Cloud Project
   - Enable Calendar API
   - Create a Service Account and download credentials
   - Get Gemini API key from Google AI Studio
   - Update your .env file with the credentials

5. **Start development servers**
   ```bash
   npm run dev
   ```

## 🔧 Configuration

### Google Calendar Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing
3. Enable the Google Calendar API
4. Create a Service Account:
   - Go to IAM & Admin > Service Accounts
   - Create new service account
   - Generate and download JSON key
   - Encode the JSON as base64: `base64 -i service-account.json`
5. Share your calendar with the service account email
6. Update `.env` with your credentials

### Gemini AI Setup

1. Go to [Google AI Studio](https://makersuite.google.com/)
2. Create an API key
3. Add the key to your `.env` file as `GEMINI_API_KEY`

## 📦 Available Scripts

### Root Level
- `npm run dev` - Start both frontend and backend in development mode
- `npm run build:all` - Build both frontend and backend for production
- `npm run start:production` - Start production servers
- `npm run install:all` - Install dependencies for both frontend and backend
- `npm run clean:all` - Clean all build artifacts and node_modules

### Backend (cd backend)
- `npm run dev` - Start development server with hot reload
- `npm run build` - Build for production
- `npm start` - Start production server

### Frontend (cd frontend)
- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build

## 🏗️ Project Structure

```
ChatBot-App/
├── backend/                 # Node.js/Express backend
│   ├── src/
│   │   ├── routes/         # API routes
│   │   ├── services/       # Business logic (AI, Calendar)
│   │   ├── types.ts        # TypeScript type definitions
│   │   └── server.ts       # Express server setup
│   ├── .env.example        # Environment variables template
│   ├── package.json        # Backend dependencies
│   └── tsconfig.json       # TypeScript configuration
├── frontend/               # React/TypeScript frontend
│   ├── src/
│   │   ├── components/     # React components
│   │   ├── types.ts        # Frontend type definitions
│   │   ├── api.ts          # API client
│   │   ├── App.tsx         # Main App component
│   │   └── main.tsx        # Entry point
│   ├── .env.example        # Environment variables template
│   ├── package.json        # Frontend dependencies
│   ├── tsconfig.json       # TypeScript configuration
│   └── vite.config.ts      # Vite configuration
├── package.json            # Root package with scripts
├── README.md               # This file
└── DEPLOYMENT.md           # Deployment instructions
```

## 🎨 UI/UX Features

- **Modern Design**: Gradient backgrounds with glassmorphism effects
- **Smooth Animations**: Fade-in effects and smooth transitions
- **Responsive Layout**: Works perfectly on mobile, tablet, and desktop
- **Real-time Indicators**: Connection status with animated indicators
- **Smart Message Formatting**: Support for bullet points, bold text, and emojis
- **Typing Indicators**: Visual feedback during AI response generation
- **Calendar View**: Interactive calendar with appointment visualization

## � API Endpoints

### Backend Endpoints

- `GET /health` - Health check endpoint
- `POST /chat` - Main chat endpoint for AI conversations

### Chat API Request Format
```json
{
  "message": "I want to book an appointment with Dr. Smith",
  "history": [
    {
      "role": "user",
      "content": "Previous message"
    }
  ]
}
```

### Chat API Response Format
```json
{
  "messages": [
    {
      "role": "assistant",
      "content": "I'd be happy to help you book an appointment..."
    }
  ]
}
```

## 🧪 Testing

The application includes error handling and fallback responses for offline scenarios. To test:

1. **Online Mode**: Normal AI-powered responses
2. **Offline Mode**: Intelligent fallback responses based on user intent
3. **Error Scenarios**: Graceful degradation with retry logic

## 🚀 Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for detailed deployment instructions for various platforms including:

- Vercel/Netlify (Frontend)
- Railway/Render (Backend)
- Docker deployment
- Environment variables setup

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🆘 Troubleshooting

### Common Issues

1. **Calendar API Issues**
   - Verify service account permissions
   - Check calendar sharing settings
   - Ensure Calendar API is enabled

2. **AI Not Responding**
   - Verify Gemini API key
   - Check API quota limits
   - Review network connectivity

3. **Build Issues**
   - Clear node_modules and reinstall
   - Check Node.js version compatibility
   - Verify TypeScript configuration

### Getting Help

- Check the [Issues](../../issues) page for known problems
- Create a new issue with detailed error information
- Include environment details and steps to reproduce

## 🙏 Acknowledgments

- Google Gemini AI for intelligent conversation handling
- Google Calendar API for appointment management
- React and TypeScript communities
- Vite for fast development experience
