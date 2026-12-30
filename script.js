// Add your email address here to turn on the contact button.
const contactEmail = "dekpahisaac28@gmail.com";
const projectBucket = "project-images";
const maximumImageSize = 700 * 1024;

const menuButton = document.querySelector(".menu-toggle");
const navigation = document.querySelector(".site-nav");
const contactLink = document.querySelector("#contact-link");
const yearLabel = document.querySelector("#current-year");
const loginToggle = document.querySelector("#owner-login-toggle");
const loginForm = document.querySelector("#owner-login");
const closeLoginButton = document.querySelector("#close-owner-login");
const ownerTools = document.querySelector("#owner-tools");
const signOutButton = document.querySelector("#owner-sign-out");
const ownerPasswordForm = document.querySelector("#owner-password-form");
const ownerPasswordTitle = document.querySelector("#owner-password-title");
const ownerPasswordHelp = document.querySelector("#owner-password-help");
const projectForm = document.querySelector("#project-form");
const cancelProjectEditButton = document.querySelector("#cancel-project-edit");
const projectGrid = document.querySelector("#project-grid");
const emptyProjectState = document.querySelector("#project-empty");
const projectStatus = document.querySelector("#project-status");
const config = window.portfolioSupabaseConfig || {};
const hasSupabaseConfig = Boolean(config.url && config.anonKey && config.ownerId &&
  ![config.url, config.anonKey, config.ownerId].some((value) => value.startsWith("YOUR_")));
const supabaseClient = hasSupabaseConfig && window.supabase
  ? window.supabase.createClient(config.url, config.anonKey)
  : null;
let currentUser = null;
let editingProjectId = null;
let recoveryPromptShown = false;

yearLabel.textContent = new Date().getFullYear();

if (contactEmail) {
  contactLink.href = `mailto:${contactEmail}`;
  contactLink.removeAttribute("aria-label");
}

function renderProjects(projects) {
  projectGrid.replaceChildren();
  emptyProjectState.hidden = projects.length > 0;

  projects.forEach((project) => {
    const card = document.createElement("article");
    card.className = "project-card";

    if (project.image_path) {
      const picture = document.createElement("img");
      picture.src = supabaseClient.storage.from(projectBucket).getPublicUrl(project.image_path).data.publicUrl;
      picture.alt = `Picture of ${project.title}`;
      picture.loading = "lazy";
      card.append(picture);
    }

    const information = document.createElement("div");
    information.className = "project-info";

    const category = document.createElement("p");
    category.className = "project-category";
    category.textContent = project.category;

    const title = document.createElement("h3");
    title.textContent = project.title;

    const description = document.createElement("p");
    description.textContent = project.description;
    information.append(category, title, description);

    if (project.link) {
      const viewLink = document.createElement("a");
      viewLink.href = project.link;
      viewLink.target = "_blank";
      viewLink.rel = "noopener noreferrer";
      viewLink.textContent = "View project";
      information.append(viewLink);
    }

    if (currentUser?.id === config.ownerId) {
      const actions = document.createElement("div");
      actions.className = "project-actions";
      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.dataset.editProject = project.id;
      editButton.textContent = "Edit";
      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.dataset.removeProject = project.id;
      removeButton.textContent = "Remove";
      actions.append(editButton, removeButton);
      information.append(actions);
    }

    card.append(information);
    projectGrid.append(card);
  });
}

async function loadProjects() {
  if (!supabaseClient) {
    projectStatus.textContent = "Project storage is not configured yet.";
    return;
  }

  const { data, error } = await supabaseClient.from("projects").select("*").order("created_at", { ascending: false });
  if (error) {
    projectStatus.textContent = "Projects could not be loaded. Check the Supabase setup.";
    return;
  }

  projectStatus.textContent = "";
  renderProjects(data || []);
}

function resetProjectForm() {
  projectForm.reset();
  delete projectForm.dataset.imagePath;
  editingProjectId = null;
  document.querySelector("#project-form-title").textContent = "Add a project";
  cancelProjectEditButton.hidden = true;
}

async function uploadProjectImage(file) {
  if (!file || !file.name) return null;
  const allowedTypes = ["image/png", "image/jpeg", "image/webp", "image/gif"];
  if (!allowedTypes.includes(file.type) || file.size > maximumImageSize) {
    throw new Error("Choose a PNG, JPG, WEBP, or GIF image under 700 KB.");
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const imagePath = `${currentUser.id}/${crypto.randomUUID()}-${safeName}`;
  const { error } = await supabaseClient.storage.from(projectBucket).upload(imagePath, file, { upsert: false });
  if (error) throw error;
  return imagePath;
}

async function removeProject(projectId) {
  const { data: project, error: findError } = await supabaseClient.from("projects").select("image_path").eq("id", projectId).single();
  if (findError) throw findError;

  const { error } = await supabaseClient.from("projects").delete().eq("id", projectId);
  if (error) throw error;

  if (project.image_path) {
    await supabaseClient.storage.from(projectBucket).remove([project.image_path]);
  }
  await loadProjects();
}

// Open the small-screen menu and close it after a visitor chooses a section.
menuButton.addEventListener("click", () => {
  const isExpanded = menuButton.getAttribute("aria-expanded") === "true";
  menuButton.setAttribute("aria-expanded", String(!isExpanded));
  menuButton.setAttribute("aria-label", isExpanded ? "Open navigation" : "Close navigation");
  navigation.classList.toggle("is-open", !isExpanded);
});

navigation.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => {
    menuButton.setAttribute("aria-expanded", "false");
    menuButton.setAttribute("aria-label", "Open navigation");
    navigation.classList.remove("is-open");
  });
});

loginToggle.addEventListener("click", () => {
  loginForm.hidden = !loginForm.hidden;
  loginToggle.setAttribute("aria-expanded", String(!loginForm.hidden));
  if (!loginForm.hidden) loginForm.elements.email.focus();
});

closeLoginButton.addEventListener("click", () => {
  loginForm.hidden = true;
  loginToggle.setAttribute("aria-expanded", "false");
  loginForm.reset();
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabaseClient) {
    projectStatus.textContent = "Owner login is not configured yet.";
    return;
  }

  const { error } = await supabaseClient.auth.signInWithPassword({
    email: loginForm.elements.email.value.trim(),
    password: loginForm.elements.password.value
  });
  if (error) projectStatus.textContent = "Sign-in failed. Check your email and password.";
});

signOutButton.addEventListener("click", async () => {
  const { error } = await supabaseClient.auth.signOut();
  if (error) projectStatus.textContent = "Could not sign out. Please try again.";
});

ownerPasswordForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (currentUser?.id !== config.ownerId) return;

  const { error } = await supabaseClient.auth.updateUser({
    password: ownerPasswordForm.elements.password.value
  });
  if (error) {
    projectStatus.textContent = "Password could not be updated. Check that it has at least 12 characters.";
    return;
  }

  ownerPasswordForm.reset();
  ownerPasswordForm.classList.remove("is-recovery");
  ownerPasswordTitle.textContent = "Set or change your login password";
  ownerPasswordHelp.hidden = true;
  recoveryPromptShown = false;
  projectStatus.textContent = "Password updated.";
});

projectForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (currentUser?.id !== config.ownerId) return;

  const saveButton = projectForm.querySelector("button[type='submit']");
  saveButton.disabled = true;
  projectStatus.textContent = "Saving project...";
  let uploadedImagePath = null;

  try {
    const formData = new FormData(projectForm);
    const linkText = formData.get("link").trim();
    let projectLink = "";
    if (linkText) {
      const linkUrl = new URL(linkText);
      if (!["https:", "http:"].includes(linkUrl.protocol)) throw new Error("Use an http:// or https:// project link.");
      projectLink = linkUrl.href;
    }

    uploadedImagePath = await uploadProjectImage(formData.get("image"));
    const project = {
      title: formData.get("title").trim(),
      category: formData.get("category"),
      description: formData.get("description").trim(),
      link: projectLink || null,
      image_path: uploadedImagePath || projectForm.dataset.imagePath || null,
      owner_id: currentUser.id
    };

    const query = editingProjectId
      ? supabaseClient.from("projects").update(project).eq("id", editingProjectId)
      : supabaseClient.from("projects").insert(project);
    const { error } = await query;
    if (error) throw error;

    if (uploadedImagePath && projectForm.dataset.imagePath) {
      await supabaseClient.storage.from(projectBucket).remove([projectForm.dataset.imagePath]);
    }
    resetProjectForm();
    projectStatus.textContent = "Project saved.";
    await loadProjects();
  } catch (error) {
    if (uploadedImagePath) await supabaseClient.storage.from(projectBucket).remove([uploadedImagePath]);
    projectStatus.textContent = error.message || "Project could not be saved.";
  } finally {
    saveButton.disabled = false;
  }
});

cancelProjectEditButton.addEventListener("click", resetProjectForm);

projectGrid.addEventListener("click", async (event) => {
  const editId = event.target.dataset.editProject;
  const removeId = event.target.dataset.removeProject;
  if (currentUser?.id !== config.ownerId) return;

  try {
    if (editId) {
      const { data, error } = await supabaseClient.from("projects").select("*").eq("id", editId).single();
      if (error) throw error;
      editingProjectId = data.id;
      projectForm.elements.title.value = data.title;
      projectForm.elements.category.value = data.category;
      projectForm.elements.description.value = data.description;
      projectForm.elements.link.value = data.link || "";
      projectForm.dataset.imagePath = data.image_path || "";
      document.querySelector("#project-form-title").textContent = "Edit project";
      cancelProjectEditButton.hidden = false;
      projectForm.elements.title.focus();
    }

    if (removeId && confirm("Remove this project?")) await removeProject(removeId);
  } catch {
    projectStatus.textContent = "That project could not be changed.";
  }
});

function updateOwnerControls(session, authEvent = "") {
  currentUser = session?.user || null;
  const isOwner = currentUser?.id === config.ownerId;
  ownerTools.hidden = !isOwner;
  loginToggle.hidden = isOwner;

  if (isOwner) {
    loginForm.hidden = true;
    loginToggle.setAttribute("aria-expanded", "false");
    const isRecovery = authEvent === "PASSWORD_RECOVERY" || window.location.hash.includes("type=recovery");
    if (isRecovery) {
      ownerPasswordForm.classList.add("is-recovery");
      ownerPasswordTitle.textContent = "Set a new password";
      ownerPasswordHelp.hidden = false;
      projectStatus.textContent = "Set a new password to finish resetting your owner login.";
      if (!recoveryPromptShown) {
        recoveryPromptShown = true;
        requestAnimationFrame(() => {
          ownerPasswordForm.scrollIntoView({ behavior: "smooth", block: "center" });
          ownerPasswordForm.elements.password.focus();
        });
      }
    }
  } else if (currentUser) {
    projectStatus.textContent = "This account is not authorized to manage projects.";
    setTimeout(() => { void supabaseClient.auth.signOut(); }, 0);
  }

  void loadProjects();
}

if (supabaseClient) {
  supabaseClient.auth.getSession().then(({ data }) => updateOwnerControls(data.session));
  supabaseClient.auth.onAuthStateChange((event, session) => updateOwnerControls(session, event));
} else {
  projectStatus.textContent = "Project storage is not configured yet.";
}
