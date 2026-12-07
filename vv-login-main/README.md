# VV Login — Login & Signup with MongoDB Atlas

A simple example project for students. You will build a web page where a user can:

1. **Sign up** (create an account) — the details are saved in **MongoDB Atlas** (a free cloud database)
2. **Log in** with their email and password
3. See a **dashboard** page and **log out**

**What you'll use:** React, CSS, **TypeScript**, **Bun**, **Express**, **MongoDB Atlas**, and **Mongoose**

> 🟦 **What is TypeScript?** TypeScript is JavaScript with **types**. You write what kind of value something is (`name: string`, `age: number`), and your editor warns you about mistakes *before* you run the code, such as a typo in a field name or a missing value.

> 🥟 **What is Bun?** Bun is a fast JavaScript runtime (like Node.js) that also installs packages (like npm). It **runs TypeScript files directly**, with no extra compile step. It also has handy features built in, such as reading `.env` files and hashing passwords, so we need fewer packages.

---

## 📁 Project structure

```
vv-login/
├── backend/
│   ├── server.ts      ← Starts Express and connects to MongoDB
│   ├── models/        ← Mongoose data models
│   ├── routes/        ← Signup, login, profile, logout and deletion APIs
│   ├── auth/          ← Signed HttpOnly login sessions
│   └── shared/        ← API types shared by the backend
├── frontend/
│   ├── src/
│   │   ├── App.tsx    ← React application routing
│   │   ├── pages/     ← Login and dashboard React pages
│   │   └── styles.css ← Application styling
│   ├── index.html     ← Vite HTML entry point
│   └── vite.config.ts ← Vite and API proxy configuration
├── .env.example       ← Template for your secret settings
├── .gitignore         ← Keeps node_modules and .env out of Git
├── bun.lock           ← Exact package versions (created by bun install)
├── tsconfig.json      ← TypeScript settings
└── package.json       ← Project info and dependencies
```

---

## 🖥️ Local server setup (run it on your PC)

You will run the VV Login server **on your own computer**. Your PC is the server, and you open the app in your browser at `http://localhost:3000`. The data is stored online in MongoDB Atlas.

```
  Your PC                                            Internet
 ┌──────────────────────────────────────────┐      ┌──────────────────┐
 │  Browser  ──▶  http://localhost:3000      │      │                  │
 │                    │                      │      │  MongoDB Atlas   │
 │                    ▼                      │      │  (your database) │
 │  Terminal: bun start  (VV Login server) ──┼─────▶│                  │
 └──────────────────────────────────────────┘      └──────────────────┘
```

### Setup checklist

Follow the steps below in order. Tick them off as you go:

| ✔ | Step | What you do | Time |
|---|------|-------------|------|
| ☐ | [Step 1](#-step-1--install-the-tools) | Install **Bun** and **VS Code** | 5 min |
| ☐ | [Step 2](#️-step-2--create-a-free-mongodb-atlas-database) | Create a free **MongoDB Atlas** database and user | 10 min |
| ☐ | [Step 3](#-step-3--get-the-project-onto-your-pc) | Get the **vv-login** folder onto your PC | 2 min |
| ☐ | [Step 4](#-step-4--install-the-projects-packages) | Run `bun install` | 1 min |
| ☐ | [Step 5](#-step-5--add-your-connection-string-env-file) | Create the **`.env`** file with your connection string | 3 min |
| ☐ | [Step 6](#️-step-6--start-the-server) | Run `bun start` and open **http://localhost:3000** | 1 min |
| ☐ | [Step 7](#-step-7--try-it-out) | Sign up, log in and check your data in Atlas | 3 min |

> ⏱️ **First time:** about 25 minutes. **Every time after that:** just open the folder in VS Code and run `bun start` (Step 6).

---

## ✅ Step 1 — Install the tools

| Tool | Why | Get it |
|------|-----|--------|
| **Bun** | Runs JavaScript and installs packages | https://bun.sh |
| **VS Code** | Code editor | https://code.visualstudio.com |

Install Bun from a terminal:

**macOS / Linux:**

```bash
curl -fsSL https://bun.sh/install | bash
```

**Windows (PowerShell):**

```bash
powershell -c "irm bun.sh/install.ps1 | iex"
```

Close and reopen the terminal, then check it works:

```bash
bun --version
```

It should print a version number (for example `1.2.0` or newer).

---

## ☁️ Step 2 — Create a free MongoDB Atlas database

1. Go to **https://www.mongodb.com/cloud/atlas/register** and create a free account.
2. Click **Create** → choose the **Free (M0)** cluster → pick a region close to you → click **Create Deployment**.
3. **Create a database user** (Atlas asks you right away):
   - Username: e.g. `student`
   - Password: click **Autogenerate** and **copy it somewhere safe**
   - Click **Create Database User**
4. **Allow network access**:
   - Left menu → **Network Access** → **Add IP Address**
   - Click **Allow Access from Anywhere** (`0.0.0.0/0`) → **Confirm**
   - *(Fine for learning. In a real app, only allow your own server's IP.)*
5. **Get your connection string**:
   - Left menu → **Database** (or **Clusters**) → click **Connect** → **Drivers**
   - Copy the string. It looks like:
     ```
     mongodb+srv://student:<db_password>@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0
     ```

### 🔐 Forgot your database password?

The database password is **not** your Atlas website login password. It belongs to the **database user** you created in step 3 above. Atlas never shows it again, so if you lost it, set a new one:

1. Go to **https://cloud.mongodb.com** and log in.
2. Left menu → **Security** → **Database Access**.
3. Find your user (e.g. `student`) → click **Edit** → **Edit Password**.
4. Click **Autogenerate Secure Password** → **Copy** (or type your own; letters and numbers only).
5. Click **Update User** and wait about 30 seconds.
6. Put the new password in your `.env` file (Step 5).

> No database user yet? On the same page click **Add New Database User** → **Password** → enter a username and password → role **Read and write to any database** → **Add User**.

---

## 📂 Step 3 — Get the project onto your PC

Get the `vv-login` folder in **one** of these ways:

- **From a ZIP file** (shared by your teacher): unzip it somewhere easy to find, like `Documents/vv-login`.
- **From Git** (if the project is in a Git repository):
  ```bash
  git clone <repository-url> vv-login
  ```

Then open it in VS Code:

1. **File → Open Folder…** → choose the `vv-login` folder.
2. Open the terminal inside VS Code: **View → Terminal** (or press <kbd>Ctrl</kbd> + <kbd>`</kbd>).
3. Check you're in the right folder. You should see `package.json` when you list the files:
   - macOS / Linux: `ls`
   - Windows: `dir`

> 💡 If the folder you received has a `node_modules` folder inside, you can delete it. `bun install` creates a fresh one in the next step.

---

## 📦 Step 4 — Install the project's packages

In the VS Code terminal (inside the `vv-login` folder), run:

```bash
bun install
```

This reads `package.json` and downloads the packages we need:

| Package | Purpose |
|---------|---------|
| `express` | Creates the web server and API routes |
| `mongoose` | Lets us talk to MongoDB easily (it includes its own types) |

These **dev dependencies** are only used while coding, to check types:

| Package | Purpose |
|---------|---------|
| `typescript` | Gives us the `tsc` type checker |
| `@types/express` | Type information for Express (what `req` and `res` contain) |
| `@types/bun` | Type information for Bun (`Bun.password`, `Bun.build`, …) |

And these come **built into Bun**, so there's nothing extra to install:

| Bun feature | Purpose |
|-------------|---------|
| Runs `.ts` files | No need to compile TypeScript before running |
| `Bun.password` | Scrambles (hashes) passwords so we never store the real password |
| `Bun.build` | Turns our browser TypeScript (`client/*.ts`) into JavaScript |
| Automatic `.env` loading | Reads secret settings from the `.env` file |

> 💡 Starting a project from scratch? You'd run `bun init`, then `bun add express mongoose`, then `bun add -d typescript @types/express @types/bun`.

---

## 🔑 Step 5 — Add your connection string (`.env` file)

1. Make a copy of `.env.example` and name it **`.env`** (exactly that, with the dot).
2. Paste your Atlas connection string into `MONGODB_URI`:
   - Replace `<db_password>` with your database user's password
   - Add the database name **`vvlogin`** right after `.net/`

```env
MONGODB_URI=mongodb+srv://student:MyPass123@cluster0.abcde.mongodb.net/vvlogin?retryWrites=true&w=majority
PORT=3000
SESSION_SECRET=replace-with-a-random-secret-at-least-32-characters-long
```

Use a unique, random `SESSION_SECRET` of at least 32 bytes in `.env` and keep it private. If omitted, the app generates a temporary key and active sessions will be invalidated whenever the server restarts. In production, serve the app over HTTPS so session cookies are marked secure.

Profile resumes and certificates are stored as private files in the server's `private-uploads` directory (or the directory set with `PRIVATE_UPLOAD_DIR`). They are not served as public static files; downloads require the owning student's active session. Back up this directory alongside MongoDB, and use private, persistent storage when deploying the backend.

> 💡 **Creating the file:** in VS Code, right-click `.env.example` → **Copy**, then right-click the empty space → **Paste**, then right-click the copy → **Rename** → type `.env`. Windows File Explorer can hide the extension and save it as `.env.txt` by mistake, so it's easiest to do this in VS Code.

> ⚠️ **Never share or upload your `.env` file.** It contains your password. `.gitignore` already keeps it out of Git.

---

## 📈 Official opportunity updates

The Career Hub reads verified opportunities from MongoDB. The source registry includes the requested Indian government recruitment, internship/apprenticeship and company career portals. Every daily run records per-portal availability, parser status, and each source's last successful sync time.

Only the ISRO current-opportunities, UPSC active-examinations, UPSC recruitment-advertisements, and AICTE internship catalogue currently have source-specific automatic parsers. The other registered portals are monitored in **manual verification** mode until a public listing format and its official application links can be validated. A reachable careers homepage is not treated as an open vacancy feed. Portals that require login, block automated access, fail TLS validation or expose no public vacancy details are reported in the admin source status rather than counted as successful vacancy imports.

Only listings with an official source, verifiable links and a valid application window are shown as open. Internship and apprenticeship records are not created from portal names or course pages; they will appear only after a source-specific parser is validated against actual official listings. Expired records and opportunities explicitly closed by their official source are marked closed, source keys prevent duplicates, and unverified refreshes do not replace active verified listings. Temporary network and service errors are retried; a failed source is logged without preventing other sources from syncing.

Administrators can review the registry, add public HTTPS portals for manual verification, and enable or disable monitoring in Career Hub's admin panel. Newly added portals are disabled until reviewed. Adding a portal does not create opportunities or automatically grant it a parser.

To run a sync manually from the project root, configure `MONGODB_URI` and run:

```bash
bun run opportunities:sync
```

For automatic updates independent of student logins or visits, enable GitHub Actions for the repository and ensure `.github/workflows/opportunity-sync.yml` is present on the default branch. The workflow checks configured source pages daily at **02:15 UTC** (07:45 IST) and can also be started with **Actions → Daily official opportunity sync → Run workflow**. The Career Hub admin panel shows the latest successful global update, each source's last successful sync, recent errors, and a manual refresh button. Add `MONGODB_URI` as a GitHub Actions repository secret. Email delivery additionally requires the `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM` repository secrets. Do not put secret values in the workflow file.

Set `OPPORTUNITY_ADMIN_EMAILS` on the web server to a comma-separated list of administrator account email addresses to enable the protected monitoring and manual-refresh panel. In-app alerts are enabled by default; email alerts require students to opt in and require working SMTP settings.

---

## 🧭 Career roadmap

The Career Roadmap saves each student's selected goal, completed learning steps, saved learning searches, milestones and project plans to MongoDB under that student's account. Goal progress is kept when switching between goals. Skill gaps compare the selected track with skill names saved in the profile; they do not estimate proficiency.

Learning links open clearly labelled YouTube search results rather than claiming a particular video, channel, duration or thumbnail has been verified. Students can select English, Hindi, Kannada, Tamil, Telugu or Malayalam search terms. Opportunity cards use only currently open records from the official-source Career Hub.

---

## ▶️ Step 6 — Start the server

In the VS Code terminal, run:

```bash
bun start
```

You should see:

```
✅ Connected to MongoDB Atlas
🚀 VV Login is running at http://localhost:3000
```

🎉 **Your local server is running!** Open **http://localhost:3000** in your browser.

> ⚠️ **Keep the terminal open.** The server only runs while this terminal is open. If you close it, the website stops working.

### Stop the server

Click inside the terminal and press <kbd>Ctrl</kbd> + <kbd>C</kbd> (on Mac too, not Cmd). You'll get your terminal prompt back.

### Start it again next time

1. Open the `vv-login` folder in VS Code.
2. **View → Terminal**.
3. Run `bun start`.

You don't need to run `bun install` or create `.env` again. Those were one-time steps.

### Everyday commands

| Command | What it does |
|---------|--------------|
| `bun start` | Start the server |
| `bun dev` | Start the server, and **restart it automatically** every time you save a server file |
| `bun run typecheck` | Check the code for TypeScript mistakes |
| <kbd>Ctrl</kbd> + <kbd>C</kbd> | Stop the server |

> 💡 If you only change files in `client/`, you don't need to restart. Just refresh the browser page, because the server rebuilds them on every request.

### Open it from your phone (optional)

Your phone or another laptop can open the app too, if it's on the **same Wi-Fi** as your PC:

1. Find your PC's local IP address:
   - **Windows:** run `ipconfig` and look for **IPv4 Address** (e.g. `192.168.1.25`)
   - **macOS:** run `ipconfig getifaddr en0`
   - **Linux:** run `hostname -I`
2. On the phone, open `http://192.168.1.25:3000` (use your own IP).
3. On Windows, if a **firewall** popup asks about Bun, click **Allow** (Private networks).

> 💡 This only works on the same network. To put the app on the internet for anyone to use, you would need to deploy it to a hosting service. That's a good next project!

### Check your types

Bun runs TypeScript **without** checking the types, so it's fast. To find type mistakes, run:

```bash
bun run typecheck
```

No output means no mistakes. 🎉 VS Code also shows the same errors as red squiggly lines while you type.

**Try it:** in `routes/auth.ts`, change `user.name` to `user.nmae` and run `bun run typecheck`. TypeScript tells you `nmae` doesn't exist on a user. Change it back afterwards!

---

## 🧪 Step 7 — Try it out

1. Click **Sign Up**, enter a name, email and password → **Create Account**
2. You'll be switched to **Login** — log in with the same email and password
3. You'll see the **Dashboard** with your name. Click **Logout** to go back.

**See your data in Atlas:** Atlas → **Database** → **Browse Collections** → `vvlogin` → `users`.
You'll see your user, and the password will look like `$argon2id$v=19$m=65536...` — that's the **hash**, not the real password. 🔒

✅ **Setup complete!** Your local server is working and saving data to MongoDB Atlas.

---

## 🏫 Tips for classrooms and labs

- **One Atlas cluster for the whole class?** That works. Give each student their own database name in the connection string so their users don't mix:
  `...mongodb.net/vvlogin_ravi?retryWrites=true...`, `...mongodb.net/vvlogin_asha?...`
- **College Wi-Fi blocks MongoDB?** You'll see `timed out` or `ECONNREFUSED`. Try a mobile hotspot, or ask the lab admin to allow outgoing port **27017**.
- **Lab PCs without admin rights?** The Bun installer installs into your user folder, so it usually doesn't need admin rights.
- **Two projects on port 3000?** Change `PORT=3001` in `.env` and open `http://localhost:3001`.
- **Never share `.env`** in chat groups or upload it to GitHub. It contains the database password.

---

## 🧠 How it works (the flow)

```
 Browser (index.html + login.ts)           Server (Express)                 MongoDB Atlas
 ────────────────────────────────          ────────────────                 ─────────────
 Page loads
   └─ GET /js/login.js        ───────────▶ Bun.build turns client/login.ts
   ◀──────────── JavaScript ───────────────┘  into JavaScript

 Fill Sign Up form
   └─ fetch POST /api/signup  ───────────▶ routes/auth.ts
                                            • check fields
                                            • is email already used? ─────▶ findOne()
                                            • Bun.password.hash(password)
                                            • save user  ─────────────────▶ users collection
   ◀──────────── "Signup successful!" ─────┘

 Fill Login form
   └─ fetch POST /api/login   ───────────▶ routes/auth.ts
                                            • find user by email ─────────▶ findOne()
                                            • Bun.password.verify(password, hash)
   ◀──────────── "Welcome back!" + user ───┘
   └─ server sets a signed HttpOnly session cookie; save display details in localStorage
   └─ go to dashboard.html

Delete Account uses that signed session (not a user ID supplied by the browser) to delete only the logged-in user's MongoDB document.

Edit Profile loads and updates the logged-in user's name, department, and email through the session-protected `/api/profile` endpoint.
```

### Key ideas to understand

- **API route** — a URL the browser sends data to (`/api/signup`, `/api/login`). The server replies with JSON.
- **Schema / Model** — `models/User.ts` defines the fields every user has: `name`, `email`, `password`.
- **Password hashing** — `Bun.password.hash()` turns `MyPass123` into a scrambled string. On login, `Bun.password.verify()` checks if the typed password matches the hash. Even if someone sees the database, they can't read the passwords.
- **`unique: true`** on email — two people cannot register with the same email.
- **Same error for wrong email or wrong password** — "Invalid email or password". This way, attackers can't find out which emails are registered.
- **`.env`** — keeps secrets out of your code. Bun loads it automatically when the app starts.

### TypeScript ideas used in this project

| Idea | Example | Where |
|------|---------|-------|
| **Type annotation** | `function showMessage(text: string, isSuccess: boolean): void` | `client/login.ts` |
| **Interface** (the shape of an object) | `interface PublicUser { id: string; name: string; email: string }` | `shared/types.ts` |
| **Optional field** | `user?: PublicUser` → may be missing | `shared/types.ts` |
| **Union type** | `string \| null` → a string *or* null | `client/dashboard.ts` |
| **Generics** (a type inside `< >`) | `new Schema<IUser>(...)`, `getEl<HTMLInputElement>("loginEmail")` | `models/User.ts`, `client/login.ts` |
| **Typed request / response** | `Request<{}, ApiResponse, Partial<SignupBody>>` | `routes/auth.ts` |
| **`Partial<T>`** | every field of `T` becomes optional | `routes/auth.ts` |
| **`import type`** | imports only types, so nothing is added to the final JavaScript | everywhere |
| **Non-null assertion `!`** | `document.getElementById("logoutBtn")!` → "I'm sure this exists" | `client/dashboard.ts` |

💡 **Why `shared/types.ts`?** The server and the browser both import the same `ApiResponse` and `SignupBody` types. If you rename a field on one side, `bun run typecheck` shows an error on the other side too, so they can't drift apart.

💡 **Why can't the browser load `.ts` files directly?** Browsers only understand JavaScript. So when `index.html` asks for `/js/login.js`, `server.ts` uses `Bun.build` to convert `client/login.ts` into JavaScript and sends that back.

---

## 🛠️ Common problems

| Problem | Fix |
|---------|-----|
| `bun: command not found` | Bun isn't installed, or the terminal was opened before installing. Close and reopen the terminal (see Step 1). |
| `MONGODB_URI is missing` | You haven't created the `.env` file, it's named wrong (`.env.txt`, `env`), or you ran `bun start` from a different folder. |
| `Bun is not defined` / `Unknown file extension ".ts"` | You ran the app with `node` instead of `bun`. Always use `bun start`. |
| Red squiggles in VS Code but the app runs fine | That's a type error. Bun doesn't check types, but you should still fix it. Run `bun run typecheck` to see the full message. |
| VS Code says `Cannot find name 'Bun'` | Run `bun install` so `@types/bun` is installed, then reload VS Code (**Cmd/Ctrl+Shift+P → Reload Window**). |
| Page works but buttons do nothing | The browser code failed to build. Look at the server terminal for the error, and check the browser console (**F12 → Console**). |
| `bad auth : authentication failed` | Wrong username/password in the connection string. Reset the password (see [Forgot your database password?](#-forgot-your-database-password)). |
| `Could not connect ... timed out` / `ECONNREFUSED` | Your IP isn't allowed. Atlas → **Network Access** → add `0.0.0.0/0`. Some college/office Wi-Fi blocks MongoDB — try a mobile hotspot. |
| Password contains `@`, `#`, `/` etc. | These break the URL. Use a password with only letters and numbers, or URL-encode it (`@` → `%40`). |
| `Cannot find module 'express'` | Run `bun install` inside the `vv-login` folder. |
| `EADDRINUSE: port 3000` | Something else uses port 3000. Change `PORT=3001` in `.env`. |
| Page says "Cannot reach the server" / browser shows "This site can't be reached" | The server isn't running. Did you close the terminal or press Ctrl + C? Run `bun start` again. |
| Phone can't open `http://<your-IP>:3000` | Check the phone is on the same Wi-Fi, you used the right IP, and the firewall allows Bun. Some college Wi-Fi blocks device-to-device connections. |
| `package.json not found` / `Script not found "start"` | Your terminal is in the wrong folder. Open the `vv-login` folder itself in VS Code (Step 3). |

---

## 🚀 Challenges (try these next!)

1. Add a **"Confirm password"** field to the signup form and check both match.
2. Show the user's **signup date** (`createdAt`) on the dashboard.
3. Add a **phone number** field to the User model and the form. *(Hint: add it to `IUser`, the schema, `SignupBody` and `PublicUser`, then let `bun run typecheck` tell you what else needs updating.)*
4. Add server-side session revocation or account recovery.
5. Add a **"Show password"** 👁️ toggle button.

> ℹ️ **Note for learners:** The dashboard name and email are cached in `localStorage` for display, but protected account actions use the signed HttpOnly session cookie, which browser JavaScript cannot read or modify.
