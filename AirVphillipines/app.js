
import { auth, db } from "./firebase.js";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";

import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  runTransaction
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

let currentUser = null;
let currentRole = "customer";
let selectedPackage = null;

const $ = id => document.getElementById(id);

// REGISTER
$("registerBtn").onclick = async () => {
  try {
    const credential =
  await createUserWithEmailAndPassword(
    auth,
    email,
    password
  );

    if (!name || !email || password.length < 6) {
      throw new Error("Enter your name, email and a password of at least 6 characters.");
    }

    const credential = await createUserWithEmailAndPassword(
      auth, email, password
    );

    await setDoc(doc(db, "users", credential.user.uid), {
  uid: credential.user.uid,
  fullName: name,
  email,
  role: "customer",
  createdAt: serverTimestamp()
});

    $("authMessage").textContent = "Registration successful!";
  } catch (error) {
    $("authMessage").textContent = error.message;
  }
};

const profileRef = doc(db, "users", user.uid);
const profileSnapshot = await getDoc(profileRef);

if (!profileSnapshot.exists()) {
  throw new Error("User profile not found.");
}

const profile = profileSnapshot.data();
currentRole = profile.role || "customer";

$("welcome").textContent = "Welcome, " + profile.fullName;

// LOGOUT
$("logoutBtn").onclick = () => signOut(auth);

// AUTHENTICATION STATE
onAuthStateChanged(auth, async user => {
  currentUser = user;

  $("authPanel").classList.toggle("hidden", !!user);
  $("userPanel").classList.toggle("hidden", !user);

  if (!user) {
    currentRole = "customer";
    $("adminPanel").classList.add("hidden");
    $("bookingPanel").classList.add("hidden");
    $("welcome").textContent = "";
    $("myBookings").innerHTML = "";
    await loadDestinations();
    return;
  }

  try {
    const q = query(
      collection(db, "users"),
      where("uid", "==", user.uid)
    );

    const result = await getDocs(q);

    if (result.empty) throw new Error("User profile not found.");

    currentRole = result.docs[0].data().role || "customer";

    $("welcome").textContent =
      "Welcome, " + result.docs[0].data().fullName;

    $("adminPanel").classList.toggle(
      "hidden", currentRole !== "admin"
    );

    await loadDestinations();
    await loadMyBookings();

    if (currentRole === "admin") {
      await loadAllBookings();
    }
  } catch (error) {
    console.error(error);
    $("welcome").textContent = "Unable to load your profile.";
  }
});

// LOAD DESTINATIONS
let destinationCache = [];

async function loadDestinations() {
  const container = $("destinations");
  container.innerHTML = "Loading destinations...";

  try {
    const snapshot = await getDocs(
      collection(db, "destinations")
    );

    destinationCache = snapshot.docs.map(d => ({
      id: d.id,
      ...d.data()
    })).filter(d => d.status === "active");

    renderDestinations(destinationCache);
  } catch (error) {
    container.textContent = error.message;
  }
}

function renderDestinations(items) {
  $("destinations").innerHTML = "";

  items.forEach(place => {
    const card = document.createElement("div");
    card.className = "destination";

    const image = document.createElement("img");
image.width = 800;
image.height = 450;
image.loading = "lazy";
image.decoding = "async";
image.src = place.image || "";
image.alt = place.name || "Destination";
    const title = document.createElement("h3");
    title.textContent = place.name;

    const location = document.createElement("p");
    location.textContent = place.location;

    const price = document.createElement("p");
    price.textContent = "Price: ₱" + place.price;

    const button = document.createElement("button");
    button.textContent = "Book Now";
    button.disabled = place.availableSlots <= 0;

    button.onclick = () => {
      if (!currentUser) {
        alert("Please login first.");
        return;
      }

      selectedPackage = place;

      $("selectedDestination").textContent =
        place.name + " - ₱" + place.price + " per person";

      $("bookingPanel").classList.remove("hidden");
      $("travelDate").min =
        new Date().toISOString().split("T")[0];
    };

    card.append(image, title, location, price, button);
    $("destinations").appendChild(card);
  });
}

// SEARCH DESTINATIONS
$("searchInput").addEventListener("input", event => {
  const keyword = event.target.value.toLowerCase();

  renderDestinations(destinationCache.filter(place =>
    (place.name || "").toLowerCase().includes(keyword) ||
    (place.location || "").toLowerCase().includes(keyword)
  ));
});

// CREATE BOOKING
$("confirmBooking").onclick = async () => {
  if (!currentUser || !selectedPackage) return;

  const date = $("travelDate").value;
  const travelers = Number($("travelers").value);

  if (!date || !Number.isSafeInteger(travelers) || travelers < 1) {
    $("bookingMessage").textContent = "Enter a valid date and traveler count.";
    return;
  }

  if (date < new Date().toISOString().split("T")[0]) {
    $("bookingMessage").textContent = "Travel date cannot be in the past.";
    return;
  }

  try {
    const profileQuery = query(
      collection(db, "users"),
      where("uid", "==", currentUser.uid)
    );

    const profileSnapshot = await getDocs(profileQuery);

    if (profileSnapshot.empty) throw new Error("Profile not found.");

    const profile = profileSnapshot.docs[0].data();

    const destinationRef = doc(
      db, "destinations", selectedPackage.id
    );

    const bookingRef = doc(collection(db, "bookings"));

    await runTransaction(db, async transaction => {
      const destination = await transaction.get(destinationRef);

      if (!destination.exists()) {
        throw new Error("Destination no longer exists.");
      }

      const data = destination.data();

      if (data.status !== "active" ||
          data.availableSlots < travelers) {
        throw new Error("Not enough available slots.");
      }

      transaction.update(destinationRef, {
        availableSlots: data.availableSlots - travelers
      });

      transaction.set(bookingRef, {
        userId: currentUser.uid,
        destinationId: selectedPackage.id,
        destinationName: data.name,
        customerName: profile.fullName,
        customerEmail: currentUser.email,
        travelDate: date,
        numberOfTravelers: travelers,
        totalPrice: Number(data.price) * travelers,
        status: "pending",
        createdAt: serverTimestamp()
      });
    });

    $("bookingMessage").textContent =
      "Booking submitted successfully! Awaiting confirmation.";

    $("bookingPanel").classList.add("hidden");

    await loadDestinations();
    await loadMyBookings();

  } catch (error) {
    $("bookingMessage").textContent = error.message;
  }
};

// LOAD CUSTOMER BOOKINGS
async function loadMyBookings() {
  if (!currentUser) return;

  const q = query(
    collection(db, "bookings"),
    where("userId", "==", currentUser.uid),
    orderBy("createdAt", "desc")
  );

  const snapshot = await getDocs(q);

  $("myBookings").innerHTML = "";

  snapshot.forEach(d => {
    const booking = d.data();
    const card = document.createElement("div");
    card.className = "booking";

    const details = document.createElement("p");
    details.textContent =
      `${booking.destinationName} | ${booking.travelDate} | ₱${booking.totalPrice} | ${booking.status}`;

    card.appendChild(details);

    if (booking.status === "pending") {
      const cancel = document.createElement("button");
      cancel.textContent = "Cancel Booking";

      cancel.onclick = () => cancelBooking(d.id, booking);

      card.appendChild(cancel);
    }

    $("myBookings").appendChild(card);
  });
}

// CANCEL BOOKING
async function cancelBooking(id, booking) {
  try {
    await runTransaction(db, async transaction => {
      const bookingRef = doc(db, "bookings", id);
      const destinationRef = doc(
        db, "destinations", booking.destinationId
      );

      const bookingSnap = await transaction.get(bookingRef);
      const destinationSnap = await transaction.get(destinationRef);

      if (!bookingSnap.exists() ||
          bookingSnap.data().userId !== currentUser.uid ||
          bookingSnap.data().status !== "pending") {
        throw new Error("This booking cannot be cancelled.");
      }

      transaction.update(bookingRef, {
        status: "cancelled"
      });

      if (destinationSnap.exists()) {
        transaction.update(destinationRef, {
          availableSlots:
            destinationSnap.data().availableSlots +
            booking.numberOfTravelers
        });
      }
    });

    await loadMyBookings();
    await loadDestinations();

  } catch (error) {
    alert(error.message);
  }
}

// ADMIN: ADD DESTINATION
$("addPackage").onclick = async () => {
  if (currentRole !== "admin") return;

  try {
    const name = $("packageName").value.trim();
    const location = $("packageLocation").value.trim();
    const price = Number($("packagePrice").value);
    const slots = Number($("packageSlots").value);
    const image = $("packageImage").value.trim();

    if (!name || !location ||
        !Number.isFinite(price) || price <= 0 ||
        !Number.isSafeInteger(slots) || slots < 0) {
      throw new Error("Enter valid package information.");
    }

    await addDoc(collection(db, "destinations"), {
      name,
      location,
      price,
      availableSlots: slots,
      image,
      status: "active",
      createdAt: serverTimestamp()
    });

    alert("Destination added!");

    await loadDestinations();

  } catch (error) {
    alert(error.message);
  }
};

// ADMIN: LOAD ALL BOOKINGS
async function loadAllBookings() {
  if (currentRole !== "admin") return;

  const snapshot = await getDocs(
    collection(db, "bookings")
  );

  $("allBookings").innerHTML = "";

  snapshot.forEach(d => {
    const booking = d.data();

    const card = document.createElement("div");
    card.className = "booking";

    const details = document.createElement("p");
    details.textContent =
      `${booking.customerName} - ${booking.destinationName} - ${booking.status}`;

    card.appendChild(details);

    if (booking.status === "pending") {
      ["confirmed", "rejected"].forEach(status => {
        const button = document.createElement("button");
        button.textContent = status;

        button.onclick = async () => {
          await updateDoc(doc(db, "bookings", d.id), {
            status
          });

          await loadAllBookings();
        };

        card.appendChild(button);
      });
    }

    $("allBookings").appendChild(card);
  });
}
