(function () {
  var loginView = document.getElementById("admin-login-view");
  var dashboardView = document.getElementById("admin-dashboard-view");
  var loginForm = document.getElementById("admin-login-form");
  var loginStatus = document.getElementById("admin-login-status");
  var logoutButton = document.getElementById("admin-logout");
  var currentEmail = document.getElementById("admin-current-email");
  var filtersForm = document.getElementById("admin-filters");
  var searchInput = document.getElementById("admin-search");
  var statusFilter = document.getElementById("admin-status-filter");
  var typeFilter = document.getElementById("admin-type-filter");
  var results = document.getElementById("admin-results");
  var statusMessage = document.getElementById("admin-status");
  var pagination = document.getElementById("admin-pagination");
  var prevButton = document.getElementById("admin-prev");
  var nextButton = document.getElementById("admin-next");
  var pageInfo = document.getElementById("admin-page-info");

  var EXPERIENCE_LABELS = {
    "none": "No experience",
    "a-little": "A little experience",
    "some": "Some experience",
    "licensed": "I already have a licence"
  };

  var SCHEDULE_LABELS = {
    "weekday-morning": "Weekday mornings",
    "weekday-afternoon": "Weekday afternoons",
    "weekday-evening": "Weekday evenings",
    "weekend": "Weekends",
    "flexible": "Flexible / not sure"
  };

  var STATUS_LABELS = {
    "new": "New",
    "contacted": "Contacted",
    "closed": "Closed"
  };

  var state = {
    page: 1,
    pages: 1,
    total: 0,
    q: "",
    status: "all",
    lessonType: "all",
    loading: false
  };

  var searchTimer = null;
  var authenticated = false;
  var reloadPending = false;

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function parseJson(response) {
    return response.json().catch(function () {
      return {};
    });
  }

  function formatDate(value) {
    var date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return "Unknown";
    }
    return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  }

  function setMessage(element, message, isError) {
    element.textContent = message || "";
    element.classList.toggle("form-status--error", Boolean(message && isError));
  }

  function resetState() {
    state.page = 1;
    state.pages = 1;
    state.total = 0;
    state.q = "";
    state.status = "all";
    state.lessonType = "all";
    state.loading = false;
    reloadPending = false;
    searchInput.value = "";
    statusFilter.value = "all";
    typeFilter.value = "all";
    results.innerHTML = "";
    pagination.hidden = true;
    setMessage(statusMessage, "", false);
  }

  function showLogin() {
    authenticated = false;
    dashboardView.hidden = true;
    loginView.hidden = false;
    resetState();
    setMessage(loginStatus, "", false);
    var emailInput = document.getElementById("admin-email-input");
    if (emailInput) {
      emailInput.focus();
    }
  }

  function showDashboard(admin) {
    authenticated = true;
    loginView.hidden = true;
    dashboardView.hidden = false;
    currentEmail.textContent = admin.email;
  }

  function cardHtml(item) {
    var id = Number(item.id);
    var status = Object.prototype.hasOwnProperty.call(STATUS_LABELS, item.status) ? item.status : "new";
    var lessonType = item.lesson_type === "automatic" ? "Automatic" : "Manual";
    var experience = EXPERIENCE_LABELS[item.experience] || item.experience;
    var schedule = SCHEDULE_LABELS[item.schedule] || item.schedule;
    var message = item.message
      ? '<p class="admin-enquiry__message">' + escapeHtml(item.message) + "</p>"
      : "";
    var options = Object.keys(STATUS_LABELS).map(function (value) {
      return '<option value="' + value + '"' + (value === status ? " selected" : "") + ">" + STATUS_LABELS[value] + "</option>";
    }).join("");

    return '<article class="admin-enquiry" data-id="' + id + '">' +
      '<header class="admin-enquiry__head">' +
        "<div>" +
          '<h2 class="admin-enquiry__name">' + escapeHtml(item.full_name) + "</h2>" +
          '<p class="admin-enquiry__meta">' + escapeHtml(item.email) + "<br>" + escapeHtml(item.phone) + "</p>" +
        "</div>" +
        '<span class="status-badge status-badge--' + status + '" data-badge-for="' + id + '">' + STATUS_LABELS[status] + "</span>" +
      "</header>" +
      '<dl class="admin-enquiry__details">' +
        "<div><dt>Received</dt><dd>" + escapeHtml(formatDate(item.created_at)) + "</dd></div>" +
        "<div><dt>Lesson type</dt><dd>" + lessonType + "</dd></div>" +
        "<div><dt>Experience</dt><dd>" + escapeHtml(experience) + "</dd></div>" +
        "<div><dt>Schedule</dt><dd>" + escapeHtml(schedule) + "</dd></div>" +
      "</dl>" +
      message +
      '<div class="admin-enquiry__actions">' +
        '<label for="status-' + id + '">Update status</label>' +
        '<select id="status-' + id + '" data-status-select="' + id + '" data-previous="' + status + '">' + options + "</select>" +
        '<span class="admin-enquiry__save" data-save-for="' + id + '" aria-live="polite"></span>' +
      "</div>" +
    "</article>";
  }

  function renderEnquiries(enquiries) {
    if (!enquiries.length) {
      results.innerHTML = '<p class="admin-empty">No enquiries match these filters.</p>';
      pagination.hidden = true;
      return;
    }

    results.innerHTML = enquiries.map(cardHtml).join("");
    pagination.hidden = state.pages <= 1;
    pageInfo.textContent = "Page " + state.page + " of " + state.pages;
    prevButton.disabled = state.page <= 1;
    nextButton.disabled = state.page >= state.pages;
  }

  async function loadEnquiries() {
    if (state.loading) {
      reloadPending = true;
      return;
    }

    state.loading = true;
    setMessage(statusMessage, "Loading enquiries...", false);

    try {
      var params = new URLSearchParams({
        page: String(state.page),
        limit: "20",
        q: state.q,
        status: state.status,
        lessonType: state.lessonType
      });
      var response = await fetch("/api/admin/enquiries?" + params.toString(), {
        headers: { "Accept": "application/json" }
      });
      var data = await parseJson(response);

      if (response.status === 401) {
        showLogin();
        return;
      }

      if (!response.ok) {
        setMessage(statusMessage, data.error || "Could not load enquiries.", true);
        return;
      }

      state.page = data.page;
      state.pages = data.pages;
      state.total = data.total;
      renderEnquiries(data.enquiries);
      setMessage(statusMessage, data.total + (data.total === 1 ? " enquiry found." : " enquiries found."), false);
    } catch (error) {
      setMessage(statusMessage, "Could not load enquiries. Check your connection and try again.", true);
    } finally {
      state.loading = false;
      if (reloadPending) {
        reloadPending = false;
        loadEnquiries();
      }
    }
  }

  async function checkSession() {
    try {
      var response = await fetch("/api/admin/session", {
        headers: { "Accept": "application/json" }
      });
      if (!response.ok) {
        if (!authenticated) {
          showLogin();
        }
        return;
      }
      var data = await parseJson(response);
      if (data.ok && data.admin) {
        showDashboard(data.admin);
        await loadEnquiries();
        return;
      }
      if (!authenticated) {
        showLogin();
      }
    } catch (error) {
      if (!authenticated) {
        showLogin();
      }
    }
  }

  loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    setMessage(loginStatus, "", false);

    var emailInput = document.getElementById("admin-email-input");
    var passwordInput = document.getElementById("admin-password-input");
    var email = emailInput.value.trim();
    var password = passwordInput.value;
    var button = loginForm.querySelector('button[type="submit"]');
    var label = button.textContent;

    if (!email || !password) {
      setMessage(loginStatus, "Enter your email and password.", true);
      return;
    }

    button.disabled = true;
    button.textContent = "Signing in...";

    try {
      var response = await fetch("/api/admin/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        body: JSON.stringify({ email: email, password: password })
      });
      var data = await parseJson(response);

      if (!response.ok) {
        setMessage(loginStatus, data.error || "Invalid email or password.", true);
        return;
      }

      loginForm.reset();
      showDashboard(data.admin);
      await loadEnquiries();
    } catch (error) {
      setMessage(loginStatus, "Sign-in failed. Please try again.", true);
    } finally {
      button.disabled = false;
      button.textContent = label;
    }
  });

  logoutButton.addEventListener("click", async function () {
    logoutButton.disabled = true;
    try {
      await fetch("/api/admin/logout", {
        method: "POST",
        headers: { "Accept": "application/json" }
      });
    } catch (error) {
      // The cookie is cleared server-side when possible; show the login screen either way.
    } finally {
      logoutButton.disabled = false;
      showLogin();
    }
  });

  filtersForm.addEventListener("submit", function (event) {
    event.preventDefault();
    state.page = 1;
    state.q = searchInput.value.trim();
    state.status = statusFilter.value;
    state.lessonType = typeFilter.value;
    loadEnquiries();
  });

  searchInput.addEventListener("input", function () {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(function () {
      state.page = 1;
      state.q = searchInput.value.trim();
      loadEnquiries();
    }, 300);
  });

  statusFilter.addEventListener("change", function () {
    state.page = 1;
    state.status = statusFilter.value;
    loadEnquiries();
  });

  typeFilter.addEventListener("change", function () {
    state.page = 1;
    state.lessonType = typeFilter.value;
    loadEnquiries();
  });

  prevButton.addEventListener("click", function () {
    if (state.page > 1) {
      state.page -= 1;
      loadEnquiries();
    }
  });

  nextButton.addEventListener("click", function () {
    if (state.page < state.pages) {
      state.page += 1;
      loadEnquiries();
    }
  });

  results.addEventListener("change", async function (event) {
    var select = event.target.closest("select[data-status-select]");
    if (!select) {
      return;
    }

    var id = Number(select.getAttribute("data-status-select"));
    var previous = select.getAttribute("data-previous") || "new";
    var nextStatus = select.value;
    var save = results.querySelector('[data-save-for="' + id + '"]');
    var badge = results.querySelector('[data-badge-for="' + id + '"]');

    select.disabled = true;
    if (save) {
      save.textContent = "Saving...";
      save.classList.remove("admin-enquiry__save--error");
    }

    try {
      var response = await fetch("/api/admin/enquiries", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        body: JSON.stringify({ id: id, status: nextStatus })
      });
      var data = await parseJson(response);

      if (response.status === 401) {
        showLogin();
        return;
      }

      if (!response.ok) {
        throw new Error(data.error || "Could not update the status.");
      }

      select.setAttribute("data-previous", nextStatus);
      if (badge) {
        badge.className = "status-badge status-badge--" + nextStatus;
        badge.textContent = STATUS_LABELS[nextStatus];
      }
      if (save) {
        save.textContent = "Saved.";
        save.classList.remove("admin-enquiry__save--error");
      }

      if (state.status !== "all" && state.status !== nextStatus) {
        window.setTimeout(loadEnquiries, 500);
      }
    } catch (error) {
      select.value = previous;
      if (save) {
        save.textContent = error.message || "Could not update the status.";
        save.classList.add("admin-enquiry__save--error");
      }
    } finally {
      select.disabled = false;
    }
  });

  checkSession();
})();
