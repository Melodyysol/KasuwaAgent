#!/bin/bash

# Script to push KasuwaAgent to GitHub
echo "Creating GitHub repository and pushing code..."

# Check if we're in the right directory
if [ ! -d ".git" ]; then
    echo "Error: Not in a git repository. Please run this script from the kasuwa-agent directory."
    exit 1
fi

echo "Current commit: $(git rev-parse HEAD)"

echo "
Please follow these steps to push to GitHub:

1. Go to https://github.com/new
2. Create a new repository named 'KasuwaAgent'
3. Make it public
4. Don't initialize with README
5. Run the following commands in your terminal:

   cd /Users/issaabdulwarisatere/.gemini/antigravity/scratch/kasuwa-agent
   git remote add origin https://github.com/issaabdulwaris212/KasuwaAgent.git
   git branch -M main
   git push -u origin main

The repository will be available at: https://github.com/issaabdulwaris212/KasuwaAgent
"