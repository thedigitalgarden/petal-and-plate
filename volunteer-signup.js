const form = document.getElementById("volunteerApplicationForm");
const message = document.getElementById("volunteerApplicationMessage");
const submitButton = document.getElementById("volunteerApplicationSubmit");

const endpoint = "https://vullziifxwzesobbgxzj.supabase.co/functions/v1/volunteer-application";
const publishableKey = "sb_publishable_Zaw_XhuOqQ8LRCwH7b-E-w_e7yqn-IK";
const emailJsServiceId = "service_9k33enn";
const emailJsTemplateId = "template_xednc85";
const emailJsPublicKey = "tIRZa8VNe9qPRmdrk";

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

    // The application is safely stored before attempting email delivery.
    let notificationSent = false;
    try {
      const emailjsModule = await import("https://cdn.jsdelivr.net/npm/@emailjs/browser@4/+esm");
      const emailjs = emailjsModule.default || emailjsModule;
      await emailjs.send(
        emailJsServiceId,
        emailJsTemplateId,
        {
          full_name: payload.fullName,
          name: payload.fullName,
          email: payload.email,
          interests: payload.interests,
          message: payload.message || "No additional message",
          title: "Volunteer application"
        },
        { publicKey: emailJsPublicKey }
      );
      notificationSent = true;
    } catch (emailError) {
      console.error("Volunteer application was saved, but the EmailJS notification failed.", emailError);
    }

    form.reset();
    if (notificationSent || result.emailSent) {
      showApplicationMessage("Thank you. Your application has been received, and the Petal & Plate team has been notified.");
    } else {
      showApplicationMessage("Thank you. Your application has been saved, but the email notification could not be sent. The application is still available in the volunteer portal.");
    }
  } catch (error) {
    showApplicationMessage(error.message || "Something went wrong. Please try again later.", true);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = originalText;
  }
});
