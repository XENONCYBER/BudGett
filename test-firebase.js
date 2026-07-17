const { initializeApp } = require('firebase/app');
const { getAuth } = require('firebase/auth');

const app = initializeApp({
  apiKey: "dummy",
  projectId: "dummy-id"
});

try {
  getAuth(app);
  console.log("Success");
} catch(e) {
  console.log("Error:", e.message, e.code);
}
