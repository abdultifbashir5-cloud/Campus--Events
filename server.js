require("dotenv").config();
const { Pool } = require("pg");

const express = require("express");
const axios = require("axios");
const cors = require("cors");
require("dotenv").config();
console.log("Consumer Key loaded:", !!process.env.CONSUMER_KEY);
console.log("Consumer Secret loaded:", !!process.env.CONSUMER_SECRET);

const app = express();
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_SSL === "true"
        ? { rejectUnauthorized: false }
        : false
});
async function createBookingsTable() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS bookings (
            id SERIAL PRIMARY KEY,
            checkout_request_id VARCHAR(255) UNIQUE NOT NULL,
            name VARCHAR(255) NOT NULL,
            email VARCHAR(255) NOT NULL,
            phone VARCHAR(30) NOT NULL,
            event_id VARCHAR(255) NOT NULL,
            event_name VARCHAR(255) NOT NULL,
            quantity INTEGER NOT NULL,
            total_price NUMERIC(12, 2) NOT NULL,
            status VARCHAR(20) DEFAULT 'pending',
            receipt VARCHAR(100),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    console.log("Bookings table is ready.");
}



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
            CallBackURL: "https://campus-events-e0ye.onrender.com/callback",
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

await pool.query(
    `INSERT INTO bookings (
        checkout_request_id,
        name,
        email,
        phone,
        event_id,
        event_name,
        quantity,
        total_price,
        status
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
        checkoutRequestID,
        name,
        email,
        phone,
        eventId,
        eventName,
        quantity,
        totalPrice,
        "pending"
    ]
);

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
app.get("/payment-status/:checkoutRequestID", async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM bookings WHERE checkout_request_id = $1",
            [req.params.checkoutRequestID]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Payment request not found."
            });
        }

        const booking = result.rows[0];

        res.json({
            success: true,
            status: booking.status,
            booking: booking.status === "paid" ? booking : null
        });

    } catch (error) {
        console.error("Payment status error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not check payment status."
        });
    }
});
app.get("/my-bookings/:email", async (req, res) => {
    try {
        const email = req.params.email;

        const result = await pool.query(
            `SELECT name, email, event_name, quantity,
                    total_price, checkout_request_id, receipt, status
             FROM bookings
             WHERE LOWER(email) = LOWER($1)
             AND status = 'paid'
             ORDER BY id DESC`,
            [email]
        );

        res.json({
            success: true,
            bookings: result.rows
        });

    } catch (error) {
        console.error("My bookings error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not retrieve bookings."
        });
    }
});

app.post("/callback", async (req, res) => {
    try {
        const callbackData = req.body.Body?.stkCallback;

        if (!callbackData) {
            return res.status(400).json({
                ResultCode: 1,
                ResultDesc: "Invalid callback data"
            });
        }

        const checkoutRequestID = callbackData.CheckoutRequestID;

     if (callbackData.ResultCode === 0) {

    const receipt = callbackData.CallbackMetadata?.Item
        ?.find(item => item.Name === "MpesaReceiptNumber")?.Value;

    const updateResult = await pool.query(
        `UPDATE bookings
         SET status = 'paid', receipt = $1
         WHERE checkout_request_id = $2`,
        [receipt || null, checkoutRequestID]
    );

    console.log("Payment successful:", receipt);
    console.log("Bookings updated:", updateResult.rowCount);
    console.log("Checkout ID:", checkoutRequestID);

} else {

    const updateResult = await pool.query(
        `UPDATE bookings
         SET status = 'failed'
         WHERE checkout_request_id = $1`,
        [checkoutRequestID]
    );

    console.log("Payment failed:", callbackData.ResultDesc);
    console.log("Bookings updated:", updateResult.rowCount);
}

        res.status(200).json({
            ResultCode: 0,
            ResultDesc: "Accepted"
        });

    } catch (error) {
        console.error("Callback database error:", error.message);

        res.status(500).json({
            ResultCode: 1,
            ResultDesc: "Callback processing failed"
        });
    }
});
createBookingsTable()
    .then(() => {
        app.listen(3000, () => {
            console.log("Server running on port 3000");
        });
    })
    .catch(error => {
        console.error("Database setup failed:", error);
    });