(function () {
  var form = document.getElementById("enquiry-form");
  if (!form) {
    return;
  }

  var successPanel = document.getElementById("enquiry-success");
  var status = document.getElementById("form-status");
  var submitButton = form.querySelector('button[type="submit"]');
  var submitLabel = submitButton.textContent;

  var experiences = ["none", "a-little", "some", "licensed"];
  var schedules = ["weekday-morning", "weekday-afternoon", "weekday-evening", "weekend", "flexible"];

  function valueOf(name) {
    var field = form.elements[name];
    return field && typeof field.value === "string" ? field.value.trim() : "";
  }

  function fieldWrapper(name) {
    return form.querySelector('[data-field="' + name + '"]');
  }

  function errorElement(name) {
    return document.getElementById(name + "-error");
  }

  function setError(name, message) {
    var wrapper = fieldWrapper(name);
    var error = errorElement(name);
    if (error) {
      error.textContent = message;
    }
    if (!wrapper) {
      return;
    }
    wrapper.classList.toggle("is-invalid", Boolean(message));
    var inputs = wrapper.querySelectorAll("input, select, textarea");
    for (var i = 0; i < inputs.length; i += 1) {
      if (message) {
        inputs[i].setAttribute("aria-invalid", "true");
      } else {
        inputs[i].removeAttribute("aria-invalid");
      }
    }
  }

  function clearStatus() {
    status.textContent = "";
    status.classList.remove("form-status--error");
  }

  function showStatus(message) {
    status.textContent = message;
    status.classList.add("form-status--error");
  }

  function validateField(name) {
    var value = valueOf(name);

    if (name === "fullName") {
      if (value.length < 2) {
        return "Please enter your full name.";
      }
      if (value.length > 100) {
        return "Please keep your name under 100 characters.";
      }
      return "";
    }

    if (name === "phone") {
      var digits = value.replace(/\D/g, "");
      if (!/^[+()\-\s\d]+$/.test(value) || digits.length < 7 || digits.length > 15) {
        return "Please enter a valid phone number.";
      }
      return "";
    }

    if (name === "email") {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || value.length > 254) {
        return "Please enter a valid email address.";
      }
      return "";
    }

    if (name === "lessonType") {
      if (value !== "manual" && value !== "automatic") {
        return "Please choose manual or automatic.";
      }
      return "";
    }

    if (name === "experience") {
      if (experiences.indexOf(value) === -1) {
        return "Please tell us your driving experience.";
      }
      return "";
    }

    if (name === "schedule") {
      if (schedules.indexOf(value) === -1) {
        return "Please choose a preferred schedule.";
      }
      return "";
    }

    if (name === "message") {
      if (value.length > 1000) {
        return "Please keep your message under 1000 characters.";
      }
      return "";
    }

    return "";
  }

  var names = ["fullName", "phone", "email", "lessonType", "experience", "schedule", "message"];

  function validateAll() {
    var firstInvalid = null;
    for (var i = 0; i < names.length; i += 1) {
      var message = validateField(names[i]);
      setError(names[i], message);
      if (message && !firstInvalid) {
        firstInvalid = fieldWrapper(names[i]);
      }
    }
    return firstInvalid;
  }

  for (var i = 0; i < names.length; i += 1) {
    (function (name) {
      var wrapper = fieldWrapper(name);
      if (!wrapper) {
        return;
      }
      var inputs = wrapper.querySelectorAll("input, select, textarea");
      for (var j = 0; j < inputs.length; j += 1) {
        inputs[j].addEventListener("blur", function () {
          setError(name, validateField(name));
        });
        inputs[j].addEventListener("input", function () {
          if (wrapper.classList.contains("is-invalid")) {
            setError(name, validateField(name));
          }
        });
        inputs[j].addEventListener("change", function () {
          if (wrapper.classList.contains("is-invalid")) {
            setError(name, validateField(name));
          }
        });
      }
    })(names[i]);
  }

  function setSubmitting(isSubmitting) {
    submitButton.disabled = isSubmitting;
    submitButton.textContent = isSubmitting ? "Sending enquiry..." : submitLabel;
  }

  function showSuccess() {
    form.hidden = true;
    successPanel.hidden = false;
    successPanel.focus();
    successPanel.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    clearStatus();

    if (form.elements._gotcha && form.elements._gotcha.value) {
      showSuccess();
      return;
    }

    var firstInvalid = validateAll();
    if (firstInvalid) {
      var focusTarget = firstInvalid.querySelector("input, select, textarea");
      if (focusTarget) {
        focusTarget.focus();
      }
      showStatus("Please check the highlighted details.");
      return;
    }

    var payload = {
      fullName: valueOf("fullName"),
      phone: valueOf("phone"),
      email: valueOf("email"),
      lessonType: valueOf("lessonType"),
      experience: valueOf("experience"),
      schedule: valueOf("schedule"),
      message: valueOf("message"),
      _gotcha: form.elements._gotcha ? form.elements._gotcha.value : ""
    };

    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var timeout = controller ? window.setTimeout(function () { controller.abort(); }, 15000) : null;

    setSubmitting(true);

    fetch("/api/enquire", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify(payload),
      signal: controller ? controller.signal : undefined
    })
      .then(function (response) {
        return response.json().catch(function () { return {}; }).then(function (data) {
          return { ok: response.ok, data: data };
        });
      })
      .then(function (result) {
        if (!result.ok) {
          if (result.data && result.data.fields) {
            for (var key in result.data.fields) {
              if (Object.prototype.hasOwnProperty.call(result.data.fields, key)) {
                setError(key, result.data.fields[key]);
              }
            }
          }
          showStatus((result.data && result.data.error) || "We could not send your enquiry. Please try again.");
          return;
        }
        form.reset();
        showSuccess();
      })
      .catch(function () {
        showStatus("We could not send your enquiry. Please check your connection and try again.");
      })
      .then(function () {
        if (timeout) {
          window.clearTimeout(timeout);
        }
        if (!successPanel.hidden) {
          return;
        }
        setSubmitting(false);
      });
  });
})();
