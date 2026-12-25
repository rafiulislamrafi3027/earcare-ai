# Otoscopic AI Portal

A doctor-only website for otoscopic ear images. A doctor logs in, enters the patient's details, adds an ear image and gets the AI result
(Chronic otitis media, Earwax plug, Myringosclerosis or Normal) with class probabilities, the preprocessed image, Grad-CAM and Grad-CAM++.
Every examination is saved in MongoDB and can be opened again from the history.

**Stack:** HTML, CSS and JavaScript (no framework) · Node.js + Express · MongoDB (Mongoose).
**Model:** the DenseNet121 + DeiT-S ensemble running on your Hugging Face Space (from the Kaggle notebook), called through its `/predict` API.

*Research decision-support tool only: not a medical device and not a diagnosis.*

## How it works

```
Browser (doctor) ──► Express server ──► Hugging Face Space (/predict)
                         │
                         └──► MongoDB (users, examinations, images)
```

* Only the administrator creates accounts; there is no public sign-up.
* Doctors see only their own examinations; the administrator sees all and can delete them.
* Sessions use a signed, httpOnly cookie (JWT). Passwords are hashed with bcrypt. Login attempts are rate-limited.

## Run it on your computer

1. Install **Node.js 18.17 or newer** and **MongoDB** (or create a free cluster on MongoDB Atlas).
2. In this folder:
   ```bash
   npm install
   cp .env.example .env
   ```
3. Edit `.env`:
   * `MONGODB_URI`: your MongoDB address.
   * `JWT_SECRET`: a long random string (`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`).
   * `HF_SPACE`: your Space, e.g. `rafi3027/otoscopic-ear-classifier`.
   * `ADMIN_EMAIL` and `ADMIN_PASSWORD`: your first admin account (created on the first start; then remove the password from `.env`).
     Or create it later with `npm run create-admin`.
4. Start:
   ```bash
   npm start
   ```
   Open http://localhost:3000, log in as admin, go to **Doctors** and create the doctors' accounts.

## Pages

| Page | Who | What |
|---|---|---|
| `/login` | everyone | log in |
| `/` | doctors, admin | new examination: patient details + image → AI result |
| `/history` | doctors, admin | search and open earlier examinations |
| `/exam?id=…` | doctors, admin | one examination, printable |
| `/admin` | admin | create doctor accounts, reset passwords, deactivate accounts |
| `/account` | everyone logged in | change own password |

## Put it online

Any Node.js host works (Render, Railway, a VPS). Use MongoDB Atlas for the database, set the same variables as in `.env`
on the host, set `NODE_ENV=production` (cookies then require HTTPS) and the start command `npm start`.
The model itself runs on Hugging Face, so the server needs no GPU and little memory.

The free Hugging Face Space sleeps after a while without use; the first request then takes up to a minute while it wakes up.
The new-examination page wakes it up as soon as it opens and shows the model status.
