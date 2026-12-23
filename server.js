require("dotenv").config();

const express = require("express");
const axios = require("axios");
const cors = require("cors");
require("dotenv").config();
console.log("Consumer Key loaded:", !!process.env.CONSUMER_KEY);
console.log("Consumer Secret loaded:", !!process.env.CONSUMER_SECRET);

const app = express();
const pendingBookings = new Map();

app.use(express.json());
app.use(cors());
app.use((req, res, next) => {
    console.log("INCOMING REQUEST:", req.method, req.url);
    next();
});

const consumerKey = process.env.CONSUMER_KEY;
const consumerSecret = process.env.CONSUMER_SECRET;

async function getAccessToken() {
    if (!consumerKey || !consumerSecret) {
        throw new Error("Consumer Key or Consumer Secret is missing.");
    }

    const credentials = Buffer.from(
        `${consumerKey}:${consumerSecret}`
    ).toString("base64");

    const response = await axios.get(
        "https://api.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials",
        {
            headers: {
                Authorization: `Basic ${credentials}`
            }
        }
    );

    return response.data.access_token;
}
async function stkPush(phone, amount) {
    const token = await getAccessToken();

    const shortcode = process.env.BUSINESS_SHORTCODE;
    const passkey = process.env.PASSKEY;
    const tillNumber = process.env.TILL_NUMBER;

    const timestamp = new Date()
        .toISOString()
        .replace(/[-T:.Z]/g, "")
        .slice(0, 14);

    const password = Buffer.from(
        shortcode + passkey + timestamp
    ).toString("base64");

    const response = await axios.post(
        "https://api.safaricom.co.ke/mpesa/stkpush/v1/processrequest",
        {
            BusinessShortCode: shortcode,
            Password: password,
            Timestamp: timestamp,
            TransactionType: "CustomerBuyGoodsOnline",
            Amount: Number(amount),
            PartyA: phone,
            PartyB: tillNumber,
            PhoneNumber: phone,
            CallBackURL: "https://pellet-entrench-lustrous.ngrok-free.dev/callback",
            AccountReference: "CampusTickets",
            TransactionDesc: "Event Ticket Payment"
        },
        {
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json"
            }
        }
    );

    return response.data;
}



app.get("/", (req, res) => {
    res.send("NEW SERVER IS RUNNING!");
});

app.get("/test-token", async (req, res) => {
    console.log("TEST TOKEN ROUTE WAS OPENED");
    try {
        const token = await getAccessToken();

        res.json({
            success: true,
            message: "Daraja connection successful!",
            tokenReceived: !!token
        });

    } catch (error) {
        console.error(
            "Daraja error:",
            error.response?.data || error.message
        );

        res.status(500).json({
            success: false,
            status: error.response?.status || "No HTTP response",
            error: error.response?.data || error.message
        });
    }
});
app.post("/stkpush", async (req, res) => {
    try {
       console.log("Booking data received:", req.body); 
        const { 
    name,
    email,
    phone,
    amount,
    eventId,
    eventName,
    quantity,
    totalPrice
} = req.body;

        if (
    !name ||
    !email ||
    !phone ||
    !amount ||
    !eventId ||
    !eventName ||
    !quantity
) {
    return res.status(400).json({
        success: false,
        message: "All booking details are required."
    });
} 

        console.log("Sending request to Safaricom...");
        console.log("Phone:", phone);
console.log("Amount:", amount);
        const result = await stkPush(phone, amount);
        const checkoutRequestID = result.CheckoutRequestID;

if (!checkoutRequestID) {
    throw new Error("Safaricom did not return a Checkout Request ID.");
}

pendingBookings.set(checkoutRequestID, {
    name,
    email,
    phone,
    eventId,
    eventName,
    quantity,
    totalPrice,
    status: "pending"
});

        res.json({
            success: true,
            message: "STK Push request sent!",
            data: result
        });

    } catch (error) {
        console.error(
            "STK Push error:",
            error.response?.data || error.message
        );

        res.status(500).json({
            success: false,
            error: error.response?.data || error.message
        });
    }
});
 app.get("/payment-status/:checkoutRequestID", (req, res) => {
    const booking = pendingBookings.get(req.params.checkoutRequestID);

    if (!booking) {
        return res.status(404).json({
            success: false,
            message: "Payment request not found."
        });
    }

    res.json({
        success: true,
        status: booking.status,
        booking: booking.status === "paid" ? booking : null
    });
});

app.post("/callback", (req, res) => {
    console.log("STK PUSH ROUTE ENTERED");
    console.log("CALLBACK ROUTE ENTERED");
console.log("M-Pesa callback received:", JSON.stringify(req.body, null, 2));

    const callbackData = req.body.Body?.stkCallback;

    if (!callbackData) {
        console.log("Invalid callback data");
        return res.status(400).json({
            ResultCode: 1,
            ResultDesc: "Invalid callback data"
        });
    }

    const checkoutRequestID = callbackData.CheckoutRequestID;
    const booking = pendingBookings.get(checkoutRequestID);

    if (booking) {
        if (callbackData.ResultCode === 0) {
            booking.status = "paid";
            booking.receipt = callbackData.CallbackMetadata?.Item
                ?.find(item => item.Name === "MpesaReceiptNumber")?.Value;

            console.log("Payment successful:", booking.receipt);
        } else {
            booking.status = "failed";
            console.log("Payment failed:", callbackData.ResultDesc);
        }
    }

    res.status(200).json({
        ResultCode: 0,
        ResultDesc: "Accepted"
    });
});
app.listen(3000, () => {
    console.log("Server running on port 3000");
});