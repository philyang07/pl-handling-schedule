# Powerlifting Attempt Schedule

A Next.js web application for powerlifting meet handlers to schedule their lifters' attempts leading up to their first attempt.

## Features

- **3-Column Grid Layout**: Weight (kg), Time, and Rest (minutes)
- **Dynamic Row Creation**: New rows appear automatically when all fields in the previous row are filled
- **Automatic Time Calculation**: Subsequent attempt times are calculated based on previous rest periods
- **Clean, Modern UI**: Built with Tailwind CSS for a professional appearance
- **Responsive Design**: Works on desktop and mobile devices

## How It Works

1. Enter the weight, time, and rest period for your first attempt
2. Once all three fields are filled, a second row automatically appears
3. The time field in the second row is automatically calculated (previous time minus rest period)
4. Fill in the weight and rest for the second row to reveal the third row
5. This pattern continues for up to 10 attempts

## Getting Started

First, run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Building for Production

```bash
npm run build
npm run start
```

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

1. Push your code to a GitHub repository
2. Connect your repository to Vercel
3. Vercel will automatically detect this is a Next.js project and deploy it

The app is already configured with a `vercel.json` file for optimal deployment.

## Built With

- [Next.js](https://nextjs.org) - React framework
- [TypeScript](https://www.typescriptlang.org) - Type safety
- [Tailwind CSS](https://tailwindcss.com) - Styling
- [Vercel](https://vercel.com) - Deployment platform
