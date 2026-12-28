const form = document.getElementById("volunteerApplicationForm");
const message = document.getElementById("volunteerApplicationMessage");
const submitButton = document.getElementById("volunteerApplicationSubmit");

const endpoint = "https://vullziifxwzesobbgxzj.supabase.co/functions/v1/volunteer-application";
const publishableKey = "sb_publishable_Zaw_XhuOqQ8LRCwH7b-E-w_e7yqn-IK";

function showApplicationMessage(text, isError = false) {
  message.textContent = text;
  message.dataset.state = isError ? "error" : "success";
  message.hidden = false;
}

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!form.reportValidity()) return;

  submitButton.disabled = true;
  const originalText = submitButton.textContent;
  submitButton.textContent = "Sending…";
  message.hidden = true;

  const payload = {
    fullName: document.getElementById("volunteerApplicantName").value.trim(),
    email: document.getElementById("volunteerApplicantEmail").value.trim(),
    interests: document.getElementById("volunteerApplicantInterests").value,
    message: document.getElementById("volunteerApplicantMessage").value.trim(),
    website: document.getElementById("volunteerWebsite").value
  };

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": publishableKey
      },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) {
      throw new Error(result.error || "We could not send your application. Please try again later.");
    }
    form.reset();
    if (result.emailSent) {
      showApplicationMessage("Thank you. Your application has been received, and the Petal & Plate team has been notified.");
    } else {
      showApplicationMessage("Thank you. Your application has been saved. Email notifications are still being configured, so a notification may not have been sent yet.");
    }
  } catch (error) {
    showApplicationMessage(error.message || "Something went wrong. Please try again later.", true);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = originalText;
  }
});
