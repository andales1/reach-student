# Reach

Type a hostname or IP address and Reach displays the result for that request. Local Reach sends one ICMP ping. On Vercel it checks whether a public host accepts one TCP connection on port 443.

Express renders the form and the result. Example checks are stored in code. New checks are not saved.

## Features

- Check one host
- Recent example checks
- Health check at `/health`

## Run locally

Node.js 22. `ping` must be on the PATH (`iputils-ping` on Debian and Ubuntu).

```bash
npm ci
npm start
```

Open http://localhost:3000.

## Run with Docker

```bash
docker compose up --build
```

The image installs `ping`. Compose publishes port 3000 on loopback.

## Deploy to Vercel

Deploy with the Vercel CLI and the Express preset. The hosted app uses a fixed TCP port and accepts only public hostnames or public IP addresses. A successful TCP connection indicates that port 443 answered the check. Run locally for the one-packet ICMP check.

The starter desk note is a local file excluded from the application repository and deployment.

## Project layout

```
server.js         Routes and HTML rendering
host-check.js     Host validation and reachability checks
public/           Styles
```

## Assignment notes

Host this somewhere your classmates and instructor can reach. Walk the running app until you can explain:

- what process sends the check
- what the form accepts
- what a reply looks like when the host answers and when it does not
- what else is in the repo that the page does not link

Then look for a security defect in the running system, document how to trigger it, and patch it without breaking a normal host check. Submit the hosted URL, a short architecture sketch, the writeup, and the patched repo.
