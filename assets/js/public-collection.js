// =========================================================
// MUSEO DE LUCENA
// PUBLIC ARTIFACT COLLECTION (index.html)
// assets/js/public-collection.js
//
// - Para sa mga bisitang HINDI naka-login
// - Active na artifact lang ang makikita
// - 12 artifact kada load (para hindi maubos ang Firestore reads)
// - Thumbnail ang ginagamit sa card; ang buong larawan ay
//   kinukuha lang kapag binuksan ang detalye
// =========================================================

import {
  initializeApp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";


import {
  initializeFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  limit,
  startAfter
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";


// =========================================================
// FIREBASE (magaan na bersyon, walang Auth at Storage)
// =========================================================

const firebaseConfig = {
  apiKey: "AIzaSyCx6XNTmVuCMhgaRGTlS2-5vPjPvT1K2KQ",
  authDomain: "museo-de-lucena-system.firebaseapp.com",
  projectId: "museo-de-lucena-system",
  storageBucket: "museo-de-lucena-system.firebasestorage.app",
  messagingSenderId: "936962348348",
  appId: "1:936962348348:web:24db9fed0fd2e61a9dfa39"
};


const app =
  initializeApp(
    firebaseConfig
  );


const db =
  initializeFirestore(
    app,
    {
      experimentalAutoDetectLongPolling: true
    }
  );


// =========================================================
// SETTINGS
// =========================================================

const PAGE_SIZE = 12;

const IMAGE_COLLECTION = "artifact_images";


// =========================================================
// STATE
// =========================================================

let items = [];

let cursor = null;

let hasMore = false;

let loading = false;

let selectedCategoryId = "";

let requestToken = 0;

let modalToken = 0;

const fullImageCache = new Map();

const fullImagePromises = new Map();


// =========================================================
// ELEMENTS
// =========================================================

const searchInput =
  document.getElementById("publicSearch");

const categorySelect =
  document.getElementById("publicCategory");

const resetButton =
  document.getElementById("publicReset");

const grid =
  document.getElementById("publicGrid");

const countText =
  document.getElementById("publicCount");

const loadMoreButton =
  document.getElementById("publicLoadMore");

const modal =
  document.getElementById("publicModal");

const modalClose =
  document.getElementById("publicModalClose");

const modalImage =
  document.getElementById("pmImage");

const modalPlaceholder =
  document.getElementById("pmPlaceholder");


// =========================================================
// HELPERS
// =========================================================

function escapeHTML(
  value
) {

  const div =
    document.createElement("div");

  div.textContent =
    String(value ?? "");

  return div.innerHTML;

}


function escapeAttribute(
  value
) {

  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

}


function imageSource(
  artifact
) {

  return (
    artifact.thumbData ||
    artifact.imageData ||
    artifact.imageUrl ||
    ""
  );

}


function formatDate(
  value
) {

  if (!value) {

    return "Not specified";

  }


  const parts =
    String(value).split("-");


  if (parts.length === 3) {

    const date =
      new Date(
        Number(parts[0]),
        Number(parts[1]) - 1,
        Number(parts[2])
      );


    if (!Number.isNaN(date.getTime())) {

      return new Intl.DateTimeFormat(
        "en-PH",
        {
          month: "long",
          day: "numeric",
          year: "numeric"
        }
      ).format(date);

    }

  }


  return String(value);

}


function setText(
  id,
  value,
  fallback = "Not specified"
) {

  const element =
    document.getElementById(id);

  if (element) {

    element.textContent =
      String(value || "").trim() ||
      fallback;

  }

}


// =========================================================
// CATEGORIES
// =========================================================

async function loadCategories() {

  try {

    const snapshot =
      await getDocs(
        collection(
          db,
          "categories"
        )
      );


    const categories =
      snapshot.docs
        .map(
          item => ({
            id: item.id,
            name: item.data().name || "Unnamed Category"
          })
        )
        .sort(
          (a, b) =>
            a.name.localeCompare(
              b.name
            )
        );


    categories.forEach(
      category => {

        const option =
          document.createElement("option");

        option.value =
          category.id;

        option.textContent =
          category.name;

        categorySelect?.appendChild(
          option
        );

      }
    );

  } catch (error) {

    console.error(
      "Unable to load categories:",
      error
    );

  }

}


// =========================================================
// LOAD ARTIFACTS (12 BAWAT PAGE)
// =========================================================

async function loadPage(
  reset = false
) {

  if (loading) {

    return;

  }


  loading = true;

  const token =
    ++requestToken;


  if (reset) {

    items = [];

    cursor = null;

    hasMore = false;

    grid.innerHTML = `
      <div class="collection-message">
        Loading artifacts...
      </div>
    `;

    countText.textContent =
      "Loading...";

    loadMoreButton.hidden =
      true;

  } else {

    loadMoreButton.disabled =
      true;

    loadMoreButton.textContent =
      "Loading...";

  }


  try {

    // Active lang. Kailangan ito ng Firestore Rules.

    const constraints = [
      where(
        "status",
        "==",
        "Active"
      )
    ];


    if (selectedCategoryId) {

      constraints.push(
        where(
          "categoryId",
          "==",
          selectedCategoryId
        )
      );

    }


    if (cursor) {

      constraints.push(
        startAfter(cursor)
      );

    }


    // Isa pang dagdag para malaman kung may susunod pa.

    constraints.push(
      limit(PAGE_SIZE + 1)
    );


    const snapshot =
      await getDocs(
        query(
          collection(
            db,
            "artifacts"
          ),
          ...constraints
        )
      );


    // Kung may mas bago nang request, huwag nang ipakita ito.

    if (token !== requestToken) {

      return;

    }


    const docs =
      snapshot.docs;


    hasMore =
      docs.length > PAGE_SIZE;


    const pageDocs =
      docs.slice(
        0,
        PAGE_SIZE
      );


    if (pageDocs.length) {

      cursor =
        pageDocs[
          pageDocs.length - 1
        ];

    }


    items =
      items.concat(
        pageDocs.map(
          item => ({
            id: item.id,
            ...item.data()
          })
        )
      );


    render();


  } catch (error) {

    console.error(
      "Unable to load public artifacts:",
      error
    );


    if (token !== requestToken) {

      return;

    }


    let message =
      "Please check your internet connection and refresh the page.";


    if (
      error.code ===
      "permission-denied"
    ) {

      message =
        "The collection is not available right now.";

    }


    if (!items.length) {

      grid.innerHTML = `
        <div class="collection-message">
          <strong>Unable to load the collection</strong>
          <span>${escapeHTML(message)}</span>
        </div>
      `;

      countText.textContent =
        "";

    }


  } finally {

    if (token === requestToken) {

      loading = false;

      loadMoreButton.disabled =
        false;

      loadMoreButton.textContent =
        "Load more artifacts";

      loadMoreButton.hidden =
        !hasMore;

    }

  }

}


// =========================================================
// RENDER
// =========================================================

function getVisibleItems() {

  const keyword =
    searchInput
      ? searchInput.value
          .trim()
          .toLowerCase()
      : "";


  if (!keyword) {

    return items;

  }


  return items.filter(
    artifact =>
      [
        artifact.name,
        artifact.artifactName,
        artifact.accessionNumber,
        artifact.category,
        artifact.categoryName,
        artifact.origin,
        artifact.description
      ]
        .map(
          value =>
            String(value || "")
              .toLowerCase()
        )
        .join(" ")
        .includes(keyword)
  );

}


function render() {

  const visible =
    getVisibleItems();


  const keyword =
    searchInput
      ? searchInput.value.trim()
      : "";


  if (!visible.length) {

    grid.innerHTML = `
      <div class="collection-message">
        <strong>No artifacts found</strong>
        <span>
          ${
            keyword && hasMore
              ? "No match among the artifacts loaded so far. Press “Load more artifacts” to keep searching."
              : "No artifacts match your search or filter."
          }
        </span>
      </div>
    `;

    countText.textContent =
      "0 artifacts";

    loadMoreButton.hidden =
      !hasMore;

    return;

  }


  grid.innerHTML =
    visible
      .map(
        artifact => {

          const name =
            artifact.name ||
            artifact.artifactName ||
            "Untitled Artifact";


          const category =
            artifact.category ||
            artifact.categoryName ||
            "Uncategorized";


          const source =
            imageSource(artifact);


          const initial =
            String(name)
              .trim()
              .charAt(0)
              .toUpperCase() ||
            "A";


          const picture =
            source
              ? `
                <img
                  src="${escapeAttribute(source)}"
                  alt="${escapeAttribute(name)}"
                  loading="lazy"
                >
              `
              : `<span>${escapeHTML(initial)}</span>`;


          return `
            <article
              class="collection-card"
              data-id="${escapeAttribute(artifact.id)}"
              tabindex="0"
              role="button"
              aria-label="View ${escapeAttribute(name)}"
            >

              <div class="collection-card-image">
                ${picture}
              </div>

              <div class="collection-card-body">

                <span class="collection-card-category">
                  ${escapeHTML(category)}
                </span>

                <h3>
                  ${escapeHTML(name)}
                </h3>

                <p>
                  ${escapeHTML(
                    artifact.description ||
                    "No description is currently available."
                  )}
                </p>

                <span class="collection-card-link">
                  View details →
                </span>

              </div>

            </article>
          `;

        }
      )
      .join("");


  countText.textContent =
    `${visible.length} ${
      visible.length === 1
        ? "artifact"
        : "artifacts"
    }${
      hasMore && !keyword
        ? " shown"
        : ""
    }`;


  loadMoreButton.hidden =
    !hasMore;

}


// =========================================================
// FULL IMAGE (may cache)
// =========================================================

function fetchFullImage(
  artifactId
) {

  if (fullImageCache.has(artifactId)) {

    return Promise.resolve(
      fullImageCache.get(artifactId)
    );

  }


  if (fullImagePromises.has(artifactId)) {

    return fullImagePromises.get(
      artifactId
    );

  }


  const promise =
    getDoc(
      doc(
        db,
        IMAGE_COLLECTION,
        artifactId
      )
    )
      .then(
        snapshot => {

          const data =
            snapshot.exists()
              ? snapshot.data().imageData || ""
              : "";

          if (data) {

            fullImageCache.set(
              artifactId,
              data
            );

          }

          return data;

        }
      )
      .finally(
        () => {

          fullImagePromises.delete(
            artifactId
          );

        }
      );


  fullImagePromises.set(
    artifactId,
    promise
  );


  return promise;

}


// =========================================================
// MODAL
// =========================================================

function openModal(
  artifact
) {

  const name =
    artifact.name ||
    artifact.artifactName ||
    "Untitled Artifact";


  setText(
    "pmName",
    name
  );


  setText(
    "pmAccession",
    artifact.accessionNumber
      ? `Accession No. ${artifact.accessionNumber}`
      : "",
    ""
  );


  setText(
    "pmCategory",
    artifact.category ||
    artifact.categoryName
  );


  setText(
    "pmCondition",
    artifact.condition
  );


  setText(
    "pmOrigin",
    artifact.origin
  );


  setText(
    "pmDate",
    formatDate(
      artifact.dateAcquired
    )
  );


  setText(
    "pmDescription",
    artifact.description,
    "No description is currently available."
  );


  setText(
    "pmHistory",
    artifact.historicalBackground,
    "No historical background has been recorded."
  );


  // Larawan: thumbnail muna, tapos buong larawan

  const token =
    ++modalToken;


  const cached =
    fullImageCache.get(
      artifact.id
    );


  const source =
    cached ||
    imageSource(artifact);


  if (source) {

    modalImage.src =
      source;

    modalImage.alt =
      name;

    modalImage.style.display =
      "block";

    modalPlaceholder.style.display =
      "none";

  } else {

    modalImage.removeAttribute(
      "src"
    );

    modalImage.style.display =
      "none";

    modalPlaceholder.style.display =
      "grid";

  }


  if (
    !cached &&
    artifact.hasImage &&
    !artifact.imageData
  ) {

    fetchFullImage(
      artifact.id
    )
      .then(
        full => {

          if (
            full &&
            token === modalToken
          ) {

            modalImage.src =
              full;

            modalImage.style.display =
              "block";

            modalPlaceholder.style.display =
              "none";

          }

        }
      )
      .catch(
        error => {

          console.error(
            "Unable to load full image:",
            error
          );

        }
      );

  }


  modal.classList.add(
    "show"
  );

  document.body.style.overflow =
    "hidden";

  modalClose?.focus();

}


function closeModal() {

  modalToken++;

  modal.classList.remove(
    "show"
  );

  document.body.style.overflow =
    "";

}


// =========================================================
// EVENTS
// =========================================================

function findArtifactFromEvent(
  event
) {

  const card =
    event.target.closest(
      ".collection-card"
    );


  if (!card) {

    return null;

  }


  return items.find(
    item =>
      item.id ===
      card.dataset.id
  ) || null;

}


grid?.addEventListener(
  "click",
  event => {

    const artifact =
      findArtifactFromEvent(
        event
      );

    if (artifact) {

      openModal(
        artifact
      );

    }

  }
);


grid?.addEventListener(
  "keydown",
  event => {

    if (
      event.key !== "Enter" &&
      event.key !== " "
    ) {

      return;

    }


    const artifact =
      findArtifactFromEvent(
        event
      );

    if (artifact) {

      event.preventDefault();

      openModal(
        artifact
      );

    }

  }
);


// Kukunin na ang buong larawan sa sandaling idikit ang mouse

function prefetch(
  event
) {

  const artifact =
    findArtifactFromEvent(
      event
    );


  if (
    artifact?.hasImage &&
    !artifact.imageData
  ) {

    fetchFullImage(
      artifact.id
    ).catch(
      () => {}
    );

  }

}


grid?.addEventListener(
  "pointerover",
  prefetch
);


grid?.addEventListener(
  "touchstart",
  prefetch,
  {
    passive: true
  }
);


searchInput?.addEventListener(
  "input",
  render
);


categorySelect?.addEventListener(
  "change",
  () => {

    selectedCategoryId =
      categorySelect.value;

    loadPage(true);

  }
);


resetButton?.addEventListener(
  "click",
  () => {

    if (searchInput) {

      searchInput.value =
        "";

    }


    const categoryChanged =
      selectedCategoryId !== "";


    selectedCategoryId =
      "";


    if (categorySelect) {

      categorySelect.value =
        "";

    }


    if (categoryChanged) {

      loadPage(true);

    } else {

      render();

    }

  }
);


loadMoreButton?.addEventListener(
  "click",
  () => loadPage(false)
);


modalClose?.addEventListener(
  "click",
  closeModal
);


modal?.addEventListener(
  "click",
  event => {

    if (event.target === modal) {

      closeModal();

    }

  }
);


document.addEventListener(
  "keydown",
  event => {

    if (
      event.key === "Escape" &&
      modal?.classList.contains("show")
    ) {

      closeModal();

    }

  }
);


// =========================================================
// START
// =========================================================

loadCategories();

loadPage(true);