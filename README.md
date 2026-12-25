# EarCare AI

A website for doctors that checks otoscopic (ear) images with a deep learning model. A doctor logs in, enters the patient's details, adds an ear image and gets the model's result: chronic otitis media, earwax plug, myringosclerosis or normal. The result comes with class probabilities, the preprocessed image, and Grad-CAM and Grad-CAM++ heatmaps. Every examination is saved and can be opened again from the history.

*Research decision-support tool only. It is not a medical device and does not give a diagnosis. The final decision is the doctor's.*

## Live demo and model

- **No live link yet.** Keeping the model online needs paid hosting, so the full system currently runs on my own computer. You can watch it working in the video on [my portfolio](https://rafiulislamrafi3027.github.io/my_portfolio/#projects).
- **The trained model is not in this repository.** This repository has the complete website code: frontend, backend and database models. The website needs a running model server to make predictions.

## Built with

| Part | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript (no framework) |
| Backend | Node.js, Express |
| Database | MongoDB with Mongoose |
| Model | DenseNet121 + DeiT-S ensemble (CNN + Transformer), served by a Gradio app |

## How it works

```
Browser (doctor) --> Express server --> Gradio model server (/predict)
                          |
                          +--> MongoDB (users, examinations, images)
```

- Only the administrator creates accounts. There is no public sign-up.
- Doctors see only their own examinations. The administrator sees all of them and can delete them.
- Sessions use a signed, httpOnly cookie (JWT). Passwords are hashed with bcrypt, and login attempts are rate-limited.

## Run it on your computer

You need Node.js 18.17 or newer, MongoDB (local or a free Atlas cluster), and a Gradio server that runs the model.

1. Install the packages and create the settings file:
   ```bash
   git clone https://github.com/rafiulislamrafi3027/earcare-ai.git
   cd earcare-ai
   npm install
   cp .env.example .env
   ```
2. Fill in `.env`:
   - `MONGODB_URI`: your MongoDB address.
   - `JWT_SECRET`: a long random string. Make one with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
   - `HF_SPACE`: the address of the model server. Use a local address such as `http://127.0.0.1:7860`, or the name of a Hugging Face Space such as `your-username/your-space`.
   - `ADMIN_EMAIL` and `ADMIN_PASSWORD`: your first admin account. It is created on the first start. Remove the password from `.env` afterwards. You can also create the account later with `npm run create-admin`.
3. Start the website:
   ```bash
   npm start
   ```
4. Open http://localhost:3000, log in as admin, go to **Doctors** and create the doctors' accounts.

The website opens without a model server, but new examinations cannot be analysed until one is running.

## Pages

| Page | Who can open it | What it does |
|---|---|---|
| `/` | Everyone | Home page |
| `/login` | Everyone | Log in |
| `/new` | Doctors, admin | New examination: patient details and image, then the AI result |
| `/history` | Doctors, admin | Search and open earlier examinations |
| `/exam?id=...` | Doctors, admin | One examination, ready to print |
| `/admin` | Admin | Create doctor accounts, reset passwords, deactivate accounts |
| `/account` | Everyone logged in | Change your own password |

## Author

Rafiul Islam Rafi, [portfolio](https://rafiulislamrafi3027.github.io/my_portfolio/)
