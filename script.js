console.log("JAVASCRIPT IS RUNNING")
//store all campus events
let events=[];
const STORAGE_KEY="CampusEventBooking";
//load event from json file
async function loadEvents(){
    try{
        const response=await
        fetch("events.json");
        if (!response.ok){
            throw new Error("unable to load events");
        }
    events =await response.json();

    displaysEvents();
    populateEventSelect();
    displayBookings();
    }

    catch(error){
        console.error(error);
        const eventList=document.getElementById("eventList");
        if (eventList){eventList.textContent="unable to load events";}

        }
    }
    //get bookings from localStorage
 //   function getBookings(bookings){
       // return
       // JSON.parse(localStorage.getItem(STORAGE_KEY))|| [];
 //   }
 function getBookings(){
    const storedBookings=localStorage.getItem(STORAGE_KEY);
    if(!storedBookings){
        return[];

    }
    const bookings=JSON.parse(storedBookings);
    return Array.isArray(bookings)?
    bookings:[];
 }
//save booking to localStorage
    function saveBookings(bookings){
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(bookings)
        );
    }
    //Calculate remaining tickets
    function getAvailableTickets(event){
        const bookings=getBookings();
        const bookedTickets=bookings
        .filter(bookings=>bookings.eventid===event.id)
        .reduce((total,bookings)=>Total +booking.quantity,0);
        return event.availableTickets-bookedTickets;
    
    }
    //Display campus events{
    function displaysEvents(searchTerm=""  ) {
        const eventList=document.getElementById("eventList");
        if(!eventList) return;
        eventList.innerHTML="";
        const filteredEvents=events.filter(event=>
            event.name.toLowerCase().includes(searchTerm.toLowerCase())||
            event.category. toLowerCase().includes(searchTerm.toLowerCase())
        );
        if (filteredEvents.length===0){
            eventList.textContent="No events found.";
            return;
        }
        filteredEvents.forEach(event=>{
            const card=document.createElement("div");
            card.className="event-card";
            const title=document.createElement("h3");
            title.textContent=event.name;
            const date=
            document.createElement("p");
            date.textContent="Date:" + event.date+"|Venue "+event.venue;
            const price=
            document.createElement("p");
            price.textContent="price: KSH"+event.price;
            const seats=document.createElement("p")
            seats.textContent="available tickets: " +event.availableTickets;
            const description=document.createElement("p");
            description.textContent=event.description;
            const link=document.createElement("a");
            link.href="booking.html?events=" + event.id;
            link.className="btn";
            link.textContent=event.availableTickets >0?
            "Book Tickets" :"Sold Out";
            if(event.availableTickets <=0){
                link.removeAttribute("href");
                link.style.opacity="0.5";
                link.style.pointerEvents="none";}
                card.append(
                    title,
                date,
                
                    price,
                    seats,
                    description,
                    link
                );
                eventList.appendChild(card);
            });}

    
    //search events 
    const searchInput=
    document.getElementById("searchInput");
    if( searchInput){
        searchInput.addEventListener("input",function()
    {
        displaysEvents(this.value);
    })
    }
    //fill event selection list
    function populateEventSelect(){
        const eventSelect=document.getElementById("eventSelect");
        if(!eventSelect) return;
        eventSelect.innerHTML='<option value="">Choose an events</option>';
        events.forEach(event =>{
            const option=document.createElement("option");
            option.value=event.id;
            option.textContent=event.name;
            eventSelect.appendChild(option);
        });
        const params=new URLSearchParams(window.location.search);
        const selectedEvent=params.get("event");
        if(selectedEvent){evenSelected.value=selectedEvent;updateAvailableseats();

        }

    }
    //Show available tickets
    function updateAvailableSeats(){
        const evenSelect=document.getElementById("eventSelect");
        const availableSeats=document.getElementById("availableSeats");
        if(!evenSelect || !availableSeats)return;
        const event=events.find(
            
                item=item.id===
                Number(evenSelect.value)
            );
            console.log("selected event ID:",eventId);
            console.log("Found event:",event)
            if(!event){
                availableSeats.textContent="";
                return;
            }
            availableSeats.textContent="";
            'Available tickets: ${getAvailableTickets(events)}';
        
    }
    const eventSelect=document.getElementById("evenselect");
    if(eventSelect){
        eventSelect.addEventListener("change", updateAvailableSeats);
    }
//handles ticket booking

// Handle M-Pesa ticket payment
const bookingForm = document.getElementById("bookingForm");

if (bookingForm) {
    bookingForm.addEventListener("submit", async function(e) {
        e.preventDefault();

        const name = document.getElementById("customerName").value.trim();
        const email = document.getElementById("email").value.trim();
        const phone = document.getElementById("phone").value.trim();
        const eventId = Number(document.getElementById("eventSelect").value);
        const quantity = Number(document.getElementById("ticketQuantity").value);
        const message = document.getElementById("bookMessage");

        const event = events.find(item => item.id === eventId);

        if (!name || !email || !phone || !event) {
            message.textContent = "Please complete all fields.";
            return;
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            message.textContent = "Enter a valid email address.";
            return;
        }

        if (!/^254(7|1)\d{8}$/.test(phone)) {
            message.textContent = "Enter a valid M-Pesa number, e.g. 254708374149.";
            return;
        }

        if (!Number.isInteger(quantity) || quantity < 1) {
            message.textContent = "Enter a valid ticket quantity.";
            return;
        }

        if (quantity > getAvailableTickets(event)) {
            message.textContent = "Not enough tickets available.";
            return;
        }

        const amount = event.price * quantity;

        message.textContent = "Sending M-Pesa payment request...";

        try {
            const response = await fetch("https://campus-events-e0ye.onrender.com/stkpush", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                
    name: name,
    email: email,
    phone: phone,
    amount: amount,
    eventId: eventId,
    eventName: event.name,
    quantity: quantity,
    totalPrice: amount

                })
            });

            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(result.error?.errorMessage || result.error || "Payment request failed.");
            }

            const checkoutRequestID = result.data.CheckoutRequestID;
            console.log("CHECKOUT REQUEST ID:", checkoutRequestID);

message.textContent = "Payment request sent. Enter your M-Pesa PIN, then wait for confirmation.";
console.log("STARTING PAYMENT CHECK");
let attempts = 0;

const paymentCheck = setInterval(async () => {
    attempts++;

    try {
        console.log("PAYMENT STATUS CHECK STARTED");
        const statusResponse = await fetch(
            `https://campus-events-e0ye.onrender.com/payment-status/${encodeURIComponent(checkoutRequestID)}`
        );

        const payment = await statusResponse.json();
      if (payment.status === "paid") {
    clearInterval(paymentCheck);

    const booking = payment.booking;

    if (booking) {
        const bookings = getBookings();

        const newBooking = {
            name: booking.name,
            eventName: booking.event_name,
            quantity: booking.quantity,
            reference: booking.checkout_request_id,
            totalPrice: booking.total_price
        };

        const exists = bookings.some(
            item => item.reference === newBooking.reference
        );

        if (!exists) {
            bookings.push(newBooking);
            saveBookings(bookings);
        }

        displayBookings();
    }

    message.textContent =
        "Payment successful! Your booking is confirmed.";
}  

     else if (payment.status === "failed") {
            clearInterval(paymentCheck);
            message.textContent = "Payment failed. Please try again.";
        } else if (attempts >= 24) {
            clearInterval(paymentCheck);
            message.textContent = "Payment is still pending. Please check again later.";
        }

    } catch (error) {
        console.error("Payment status error:", error);
    }
}, 5000);

        } catch (error) {
            console.error("Payment error:", error);
            message.textContent = "Unable to start payment. Please try again.";
        }
    });
}
//Display saved booking
function displayBookings(){
    const bookingList=document.getElementById("bookingList");
    
    if(!bookingList) return;
    const bookings=getBookings();
    
    bookingList.innerHTML="";
    if(bookings.length===0){
        bookingList.textContent="You have no booking yet.";
        return;
    }
    bookings.forEach(booking=>{
        const card=document.createElement("div"); card.className="booking-card";
        const title=document.createElement("h3");
        title.textContent=booking.eventName;
        const details=document.createElement("p");
        details.textContent=
        "Name:"+booking.name+"|Tickets: "+booking.quantity;
        const reference=document.createElement("p")
        reference.textContent="Reference:" + booking.reference
        const total=document.createElement("p");
        total.textContent="Total: ksh"+booking.totalPrice;
        const cancelButton=document.createElement("button")
        cancelButton.textContent="cancelBooking";
        cancelButton.className="cancel-btn";
        cancelButton.addEventListener("click",function(){
            cancelBooking(booking.reference);
        });
        card.append(title,details,reference,total,cancelButton);
        bookingList.appendChild(card);                  
        
    });
}
//cancel a b0oking
function cancelBooking(reference){
    const confirmation=confirm("Are you sure you want to cancel?");
    if (!confirmation) return;
    let bookings=getBookings();
    bookings=bookings.filter( 
        booking=>booking.reference !==reference
    );
    saveBookings(bookings);
    displayBookings();
}
//Start the application
document.getElementById("findBookings")
    .addEventListener("click", async function () {

        const email = document.getElementById("lookupEmail").value.trim();
        const bookingList = document.getElementById("bookingList");
        const bookingMessage = document.getElementById("bookingMessage");

        if (!email) {
            bookingMessage.textContent = "Please enter your email address.";
            return;
        }

        try {
            bookingMessage.textContent = "Searching bookings...";

            const response = await fetch(
                `https://campus-events-e0ye.onrender.com/my-bookings/${encodeURIComponent(email)}`
            );

            const data = await response.json();

            bookingList.innerHTML = "";

            if (!data.success || data.bookings.length === 0) {
                bookingMessage.textContent = "No confirmed bookings found.";
                return;
            }

            data.bookings.forEach(booking => {
                const card = document.createElement("div");
                card.className = "booking-card";

                card.innerHTML = `
                    <h3>${booking.event_name}</h3>
                    <p>Name: ${booking.name}</p>
                    <p>Tickets: ${booking.quantity}</p>
                    <p>Reference: ${booking.checkout_request_id}</p>
                    <p>Total: KSh ${booking.total_price}</p>
                    <p>Status: ${booking.status}</p>
                `;

                bookingList.appendChild(card);
            });

            bookingMessage.textContent = "Your confirmed bookings are displayed.";

        } catch (error) {
            console.error("Booking search error:", error);
            bookingMessage.textContent = "Unable to retrieve bookings. Please try again.";
        }
    });
loadEvents();