# GreenLoop | Smart Waste Collection & Recycling Platform

Programming Hero Assignment 10, category 0014. Next.js App Router ওয়েবসাইট এবং Express API একই রিপোজিটরিতে রাখা হয়েছে। ইন্টারফেস ইংরেজিতে, দাম বাংলাদেশি টাকায় এবং পরিমাণ কেজিতে দেখানো হয়।

## প্রথমবার চালু করুন

Node.js 22.12 বা নতুন সংস্করণ এবং Docker Desktop চালু থাকতে হবে। Docker-এর বিকল্প হিসেবে MongoDB Atlas ব্যবহার করা যায়।

1. ZIP Extract করুন। যে **GreenLoop** ফোল্ডারে **package.json** আছে সেটি VS Code-এ খুলুন।
2. Terminal → New Terminal খুলে নিচের কমান্ডগুলো দিন।

```sh
npm ci
npm run setup
docker compose up -d --wait
npm run seed
npm run dev
```

3. ব্রাউজারে **http://localhost:3000** খুলুন। Express-এর সংযোগ পরীক্ষা করতে **http://localhost:4000/api/health** খুলুন।
4. `.env` ফাইলে ADMIN_EMAIL, OPERATOR_EMAIL এবং CUSTOMER_EMAIL-এর পাশে সংশ্লিষ্ট PASSWORD পাবেন। Setup প্রতিবার নতুন প্রজেক্টের জন্য আলাদা পাসওয়ার্ড বানায়। Seed চালানোর পর এগুলো দিয়ে লগইন করা যায়। নিজের নতুন অ্যাকাউন্ট খুললে Customer ড্যাশবোর্ড পাবেন।

**MongoDB Atlas ব্যবহার করলে** setup-এর পরে `.env`-এ MONGODB_URI বদলে নিজের database-সহ Atlas connection string দিন এবং app host-এর network access দিন। Docker ধাপটি বাদ দিয়ে seed ও dev চালান। একাধিক collection-এর পরিবর্তন একসঙ্গে সংরক্ষণের জন্য replica set প্রয়োজন। Compose ফাইলটি লোকাল replica set শুরু করে।

## প্রথম পিকআপ

1. Customer হিসেবে **Request pickup** খুলুন। Paper ১০ কেজি আর Plastic ৫ কেজি, একটি ঠিকানা, এলাকা ও সময় দিয়ে review করে submit করুন। নমুনা দরে estimate ৳৭০।
2. Admin হিসেবে **Collection requests** খুলে ওই নম্বরটি খুঁজুন। সক্রিয় Operator বেছে **Approve and assign** দিন।
3. Operator হিসেবে request খুলে schedule নিশ্চিত করুন। Paper ৯ কেজি ও Plastic ৫ কেজি সংগ্রহ লিখুন। চূড়ান্ত বিল ৳৬৬। **Confirm final fee** চাপুন।
4. Stripe test mode কনফিগার করে Customer থেকে Pay করুন। টেস্ট পেমেন্টের পর webhook সার্ভারে পৌঁছালে স্ট্যাটাস PAID হবে। গেটওয়ের ন্যূনতম অঙ্ক অ্যাকাউন্ট ও মুদ্রাভেদে পরিবর্তিত হতে পারে। প্রয়োজনে বেশি ওজনের নমুনা দিয়ে পরীক্ষা করুন।
5. Operator-এর **Recycling queue** থেকে Paper-এর ৮ কেজি recycled ও ১ কেজি non-recyclable লিখুন। Plastic-এর দুই পরিমাণের যোগফল ৫ কেজি হতে হবে। সব material প্রক্রিয়ার পরে **Complete collection** চাপুন। Customer তার request timeline ও recycling summary দেখতে পাবেন।

## সংযোগগুলো চালু করুন

| সংযোগ | প্রয়োজনীয় সেটিং |
| --- | --- |
| Google login | Google OAuth web client-এর ID ও secret যথাক্রমে GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET-এ দিন। Authorized callback URL হবে APP_URL-এর শেষে /api/auth/callback/google। |
| Stripe Checkout | STRIPE_SECRET_KEY-তে test secret দিন। Stripe CLI দিয়ে নিচের listener চালিয়ে পাওয়া signing secret STRIPE_WEBHOOK_SECRET-এ দিন। |
| Gemini | GEMINI_API_KEY-তে নিজের API key দিন। প্রয়োজনে GEMINI_MODEL-এ আপনার অ্যাকাউন্টে চালু থাকা model ID দিন। |
| ছবি আপলোড | CLOUDINARY_URL-এ নিজের Cloudinary environment URL দিন। JPEG, PNG ও WebP, সর্বোচ্চ ৫ MB। Seed-এর ক্যাটাগরি ছবিগুলো প্রজেক্টেই আছে। |
| যোগাযোগ | সাইট প্রকাশের আগে NEXT_PUBLIC_CONTACT_EMAIL, NEXT_PUBLIC_CONTACT_PHONE ও NEXT_PUBLIC_SOCIAL_URL-এ প্রতিষ্ঠানের তথ্য দিন। ডিফল্ট ইমেইলটি ডেমো ঠিকানা। |

```sh
stripe listen --forward-to localhost:4000/api/stripe/webhook
```

হোস্টেড webhook-এ checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed, checkout.session.expired এবং payment_intent.payment_failed ইভেন্ট নির্বাচন করুন। Stripe dashboard-এ নিজের test-mode payment ব্যবহার করুন। Redirect পেজ টাকা প্রাপ্তির প্রমাণ হিসেবে ব্যবহৃত হয় না। কনফিগারেশন পরিবর্তনের পর সার্ভার পুনরায় চালু করুন।

## সোর্সের অবস্থান

| ফোল্ডার | কাজ |
| --- | --- |
| app, ui | Public pages, registration, role dashboards, pickup form, payment history, recycling assistant |
| api/db.js | Better Auth, MongoDB, JWT এবং database indexes |
| api/server.js | Express routes, ownership checks, lifecycle changes, payments, notifications এবং analytics |
| api/rules.js | ওজন, তারিখ, saved price এবং sorting validation |
| api/seed.js | Initial accounts, materials, service area এবং center |
| public | Homepage photo এবং category artwork |
| tests | Fee, precision, dates এবং recycling balance tests |

ওজন ডেটাবেসে গ্রামে এবং টাকা পয়সায় সংরক্ষিত হয়। পুরোনো রিকোয়েস্টের বিল তার saved unit price দিয়ে হিসাব হয়। প্রতিটি role-এর তালিকা ও statistics backend-এ তার অনুমোদিত record থেকে আসে।

## যাচাই ও deployment

```sh
npm test
npm run build
```

Frontend host-এ build command **npm ci && npm run build**, start command **npm start**। Backend host-এ **npm ci**, তারপর **npm run api**। Hosted environment-এ .env ফাইল না থাকলে backend start command **node api/server.js** এবং একবারের seed command **node api/seed.js** ব্যবহার করুন। APP_URL-এ frontend-এর public HTTPS origin এবং frontend build-এর আগেই API_ORIGIN-এ backend-এর public HTTPS origin দিন। MongoDB URI, auth secret ও provider secrets backend host-এর environment settings-এ দিন। Production-এ OAuth callback ও Stripe webhook-এর URL আপডেট করুন। Database seed একবার চালিয়ে আসল account দিয়ে তিনটি dashboard যাচাই করুন।

জমার জন্য frontend URL, backend URL, GitHub repository URL এবং তিন role-এর demo login লাগবে। নিজের .env গিটে রাখবেন না। একমাত্র মূল্যায়নকারীর জন্য নির্ধারিত demo account-এর login জমা দিন।

Homepage photograph: https://images.unsplash.com/photo-1532996122724-e3c354a0b15b . Material illustrations are bundled locally.
