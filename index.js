// index.js - Jollof Bot v2 (Restaurant Ordering + Paystack)
require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const { Twilio } = require('twilio');
const axios = require('axios');
const menu = require('./menu');
const Order = require('./models/Order');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('MongoDB connected successfully!'))
  .catch(err => {
    console.error('MongoDB connection error:', err.message);
    process.exit(1);
  });

// Twilio Client (v5+ style)
const twilioClient = new Twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);

// Simple in-memory cart (later we go save to DB)
const userCarts = {};

// Home route
app.get('/', (req, res) => {
  res.send(`
    <h1>Jollof Bot v2 Dey Live!</h1>
    <p>Send "hi" to +1 (415) 523-8886 make you see magic</p>
    <p>Paystack + WhatsApp Ordering System</p>
  `);
});

// Webhook route (Main magic happens here)
app.post('/webhook', async (req, res) => {
  const incomingMsg = (req.body.Body || '').trim().toLowerCase();
  const from = req.body.From; // e.g. whatsapp:+234...
  
  console.log(`Message from ${from}: ${incomingMsg}`);

  let reply = "I no understand o! Type *menu* to order food";

  // First time greeting
  if (incomingMsg === 'hi' || incomingMsg === 'hello') {
    reply = `Welcome to JOLLOF KING!\n\nType *menu* to see food`;
  }

  // Show menu
  else if (incomingMsg === 'menu') {
    let menuText = "OUR MENU:\n\n";
    menu.forEach(item => {
      menuText += `${item.id}. ${item.name} - ₦${item.price}\n`;
    });
    menuText += "\nReply with number to add to cart\ne.g. *1* for Jollof + Chicken";
    reply = menuText;
  }

  // Add to cart
  else if (!isNaN(incomingMsg) && parseInt(incomingMsg) >= 1 && parseInt(incomingMsg) <= menu.length) {
    const itemId = parseInt(incomingMsg);
    const item = menu.find(m => m.id === itemId);

    if (!userCarts[from]) userCarts[from] = [];
    userCarts[from].push(item);

    const total = userCarts[from].reduce((sum, i) => sum + i.price, 0);

    reply = `${item.name} added!\n\nYour Cart:\n` +
            userCarts[from].map((i, idx) => `${idx+1}. ${i.name} - ₦${i.price}`).join('\n') +
            `\n\nTotal: ₦${total}\n\nType *pay* to checkout`;
  }

  // Checkout & Paystack
  else if (incomingMsg === 'pay' && userCarts[from] && userCarts[from].length > 0) {
    const totalAmount = userCarts[from].reduce((sum, i) => sum + i.price, 0) * 100; // kobo
    const customerPhone = from.replace('whatsapp:', '');

    try {
      const paystackResponse = await axios.post(
        'https://api.paystack.co/transaction/initialize',
        {
          email: 'customer@jollofbot.com', // we fit collect real email later
          amount: totalAmount,
          callback_url: 'https://yourdomain.com/verify', // later
          metadata: { customer_phone: customerPhone }
        },
        {
          headers: {
            Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
            'Content-Type': 'application/json'
          }
        }
      );

      const paymentLink = paystackResponse.data.data.authorization_url;

      reply = `Your total = ₦${totalAmount/100}\n\nClick to pay now:\n${paymentLink}\n\nAfter payment, I go confirm your order!`;

      // Save order as pending
      const newOrder = new Order({
        customerNumber: customerPhone,
        items: userCarts[from],
        total: totalAmount/100,
        paystackRef: paystackResponse.data.data.reference
      });
      await newOrder.save();

      // Clear cart after generating link
      delete userCarts[from];

    } catch (err) {
      console.error('Paystack error:', err.response?.data || err.message);
      reply = "Payment link no gree o! Try again later";
    }
  }

  // Send reply
  try {
    await twilioClient.messages.create({
      from: process.env.TWILIO_WHATSAPP_NUMBER,
      to: from,
      body: reply
    });
    console.log('Reply sent!');
  } catch (err) {
    console.error('Twilio error:', err.message);
  }

  res.sendStatus(200);
});

// Start server
app.listen(PORT, () => {
  console.log(`Jollof Bot v2 dey live on port ${PORT}`);
  console.log(`Webhook URL: YOUR_LEAPCELL_URL/webhook`);
  console.log(`Send "join blue-sky" to +1 (415) 523-8886 to start`);
});