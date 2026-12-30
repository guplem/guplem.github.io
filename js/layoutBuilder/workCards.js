import * as textUtils from "../utils/textUtils.js";
import * as uiUtils from "../utils/uiUtils.js";
import {
  includedWorkTypes,
  excludedWorkTypes,
  includedWorkSkills,
  excludedWorkSkills,
  onClickCardSkill,
  getWorkSearchQuery,
  paintTagFilterButton,
} from "./workFilters.js";

const WORK_GRID_MAX_HEIGHT = 1400;

// Every card image that exists, by its address. A render moves the same <img>
// into the new card: a new element would show an empty frame again while it
// decodes. The first render takes the images of the static cards, which also
// carry the width and height that hold their space (root ADR 0010).
/** @type {Map<string, HTMLImageElement>} */
const cardImages = new Map();

/**
 * Display filtered works in a masonry layout
 */
export async function displayFilteredWorks() {
  // Wait for the markdown library before the grid is cleared. A wait in the
  // middle of the render would leave the grid empty, and let two renders mix.
  await textUtils.loadMarkdownParser();
  const { filteredWorks } = await getFilteredWorks();

  const allWorksElement = uiUtils.getElement("myWorkFiltered");
  if (allWorksElement.hasAttribute("data-static")) {
    for (const image of allWorksElement.querySelectorAll("img.workImage")) {
      cardImages.set(image.getAttribute("src") ?? "", /** @type {HTMLImageElement} */ (image));
    }
    allWorksElement.removeAttribute("data-static");
  }
  uiUtils.clearElement(allWorksElement);

  const containerWidth = allWorksElement.clientWidth;
  const minColumnWidth = 360;
  const columnsNumber = Math.max(1, Math.floor(containerWidth / minColumnWidth));

  const columns = [];
  const columnHeights = new Array(columnsNumber).fill(0);

  const fragment = document.createDocumentFragment();
  for (let c = 0; c < columnsNumber; c++) {
    const columnElement = document.createElement("div");
    columnElement.classList.add("myWorkColumn");
    columns.push(columnElement);
    fragment.appendChild(columnElement);
  }
  allWorksElement.appendChild(fragment);

  // Sort works by date
  filteredWorks.sort((a, b) => {
    if (a.date && b.date) {
      return new Date(b.date).getTime() - new Date(a.date).getTime();
    }
    return 0;
  });

  for (const work of filteredWorks) {
    const workElement = await createWorkCard(work);
    const shortestColumnIndex = columnHeights.indexOf(Math.min(...columnHeights));
    columns[shortestColumnIndex].appendChild(workElement);
    columnHeights[shortestColumnIndex] += workElement.offsetHeight;
  }

  // A filter or a search can leave no project; say so instead of a blank gap.
  const noResults = document.getElementById("myWorkNoResults");
  if (noResults) noResults.hidden = filteredWorks.length > 0;

  updateWorksExpandButton();
}

/**
 * Get the works that pass the current filters: the type chips, the skill chips
 * and the free-text search. Every rule must pass.
 * @param {boolean} includeSelected
 * @returns {Promise<{ filteredWorks: any[], allWorks: any[] }>}
 */
export async function getFilteredWorks(includeSelected = true) {
  const allWorks = (await textUtils.fetchAllWorks()).works;

  if (!Array.isArray(allWorks)) {
    throw new Error("Invalid data format: 'works' should be an array");
  }

  const tagFilters = {
    includedTypes: includedWorkTypes,
    excludedTypes: excludedWorkTypes,
    includedSkills: includedWorkSkills,
    excludedSkills: excludedWorkSkills,
  };

  const filteredWorks = allWorks.filter(
    (work) => textUtils.workMatchesTagFilters(work, tagFilters) && textUtils.workMatchesText(work, getWorkSearchQuery())
  );

  if (includeSelected) {
    return { filteredWorks, allWorks };
  } else {
    return { filteredWorks: allWorks.filter((work) => !filteredWorks.includes(work)), allWorks };
  }
}

/**
 * Get the image element of a work, and create it when no render made it yet.
 * @param {any} work
 * @returns {HTMLImageElement}
 */
function getCardImage(work) {
  const existingImage = cardImages.get(work.image);
  if (existingImage) return existingImage;

  const imageElement = document.createElement("img");
  imageElement.classList.add("workImage");
  imageElement.addEventListener("load", () => imageElement.setAttribute("data-loaded", ""));
  imageElement.loading = "lazy";
  imageElement.src = work.image;
  imageElement.alt = work.imageAlt || `Image for ${work.title}`;
  cardImages.set(work.image, imageElement);
  return imageElement;
}

/**
 * Create a single work card element.
 * KEEP IN SYNC: buildWorksHtml() in scripts/generateSeoBlocks.js prints the
 * same card as static HTML. A change here needs the same change there, or the
 * cards jump when this render replaces the static ones.
 * @param {any} work
 * @returns {Promise<HTMLDivElement>}
 */
async function createWorkCard(work) {
  const workElement = document.createElement("div");
  workElement.classList.add("work");
  workElement.tabIndex = 0;
  workElement.setAttribute("aria-label", work.title);

  // The image and the title link to the project's primary link (if any) as
  // real anchors, so crawlers can discover the target pages (issue #37).
  const primaryUrl = work.links?.length ? work.links[0].url : null;

  /**
   * Wrap an element in an anchor to the primary link.
   * @param {HTMLElement} element
   * @param {string} linkClass
   * @returns {HTMLAnchorElement}
   */
  const wrapInPrimaryLink = (element, linkClass) => {
    const anchorElement = document.createElement("a");
    anchorElement.href = primaryUrl;
    anchorElement.target = "_blank";
    anchorElement.rel = "external noopener";
    anchorElement.classList.add(linkClass);
    anchorElement.appendChild(element);
    return anchorElement;
  };

  if (work.image?.length) {
    const imageElement = getCardImage(work);
    if (work.imageStretched == undefined || work.imageStretched === true) {
      imageElement.classList.add("stretched");
    }
    workElement.appendChild(primaryUrl ? wrapInPrimaryLink(imageElement, "workImageLink") : imageElement);
  }

  if (work.title?.length) {
    const titleElement = document.createElement("div");
    titleElement.classList.add("workTitle");
    await uiUtils.setDataInHtmlElement(work.title, titleElement, new Map([["p", "h3"]]));
    workElement.appendChild(primaryUrl ? wrapInPrimaryLink(titleElement, "workTitleLink") : titleElement);

    workElement.id = `work_${textUtils.idFromText(work.title)}`;
  }

  if (work.date?.length) {
    const dateElement = document.createElement("div");
    dateElement.classList.add("workDate");
    workElement.appendChild(dateElement);
    await uiUtils.setDataInHtmlElement(work.date, dateElement);
  }

  if (work.description?.length) {
    const descriptionElement = document.createElement("div");
    descriptionElement.classList.add("workDescription");
    workElement.appendChild(descriptionElement);
    await uiUtils.setDataInHtmlElement(work.description, descriptionElement);
  }

  if (work.skills?.length) {
    const skillsElement = document.createElement("div");
    skillsElement.classList.add("workSkills");
    for (const skill of work.skills) {
      const skillId = textUtils.idFromText(skill);
      const skillButton = uiUtils.createButton(skill, () => onClickCardSkill(skillId, "myWorkFiltered"));
      // The card chips share the filter row's look, so one skill never looks
      // different in the two places. A card chip only toggles include: only
      // the filter rows can exclude a tag (root ADR 0014).
      paintTagFilterButton(skillButton, "skills", skillId, skill, { onCard: true });
      skillsElement.appendChild(skillButton);
    }
    workElement.appendChild(skillsElement);
  }

  if (work.links?.length) {
    const linksElement = document.createElement("div");
    linksElement.classList.add("workLinks");
    for (const link of work.links) {
      const linkElement = document.createElement("a");
      linkElement.href = link.url;
      linkElement.target = "_blank";
      linkElement.rel = "external help";
      const linkImage = document.createElement("img");
      if (link.type) {
        linkImage.src = "resources/images/icons/" + link.type + ".webp";
        linkElement.title = textUtils.capitalizeFirstLetter(link.type, true, true);
      } else {
        linkImage.src = "resources/images/icons/link.webp";
        linkElement.title = "Web";
      }
      linkElement.appendChild(linkImage);
      linksElement.appendChild(linkElement);
    }
    workElement.appendChild(linksElement);
  }

  return workElement;
}

/**
 * Update the works expand/collapse button visibility and state
 */
function updateWorksExpandButton() {
  const wrapper = document.getElementById("myWorkGridWrapper");
  const button = document.getElementById("worksExpandButton");
  const grid = document.getElementById("myWorkFiltered");
  if (!wrapper || !button || !grid) return;

  // The wrapper's scrollHeight counts its shadow padding as well as the grid,
  // which is the height its max-height has to hold.
  const needsCollapse = wrapper.scrollHeight > WORK_GRID_MAX_HEIGHT;

  if (!needsCollapse) {
    wrapper.setAttribute("data-collapsed", "false");
    wrapper.style.maxHeight = "";
    button.hidden = true;
    return;
  }

  button.hidden = false;
  const isCollapsed = wrapper.getAttribute("data-collapsed") === "true";
  if (isCollapsed) {
    wrapper.style.maxHeight = WORK_GRID_MAX_HEIGHT + "px";
  }

  // Only attach listener once
  if (!button.dataset.initialized) {
    button.dataset.initialized = "true";
    button.addEventListener("click", toggleWorksExpand);
  }

  button.textContent = isCollapsed ? "Show More Projects" : "Show Less Projects";
}

/**
 * Toggle the works grid expand/collapse state
 */
function toggleWorksExpand() {
  const wrapper = document.getElementById("myWorkGridWrapper");
  const button = document.getElementById("worksExpandButton");
  if (!wrapper || !button) return;

  const isCollapsed = wrapper.getAttribute("data-collapsed") === "true";

  if (isCollapsed) {
    wrapper.style.maxHeight = wrapper.scrollHeight + "px";
    wrapper.setAttribute("data-collapsed", "false");
    button.textContent = "Show Less Projects";
    // After transition, remove max-height so content isn't clipped on reflow
    const onEnd = () => {
      if (wrapper.getAttribute("data-collapsed") === "false") {
        wrapper.style.maxHeight = "none";
      }
      wrapper.removeEventListener("transitionend", onEnd);
    };
    wrapper.addEventListener("transitionend", onEnd);
  } else {
    // First set explicit max-height to current height so transition has a starting point
    wrapper.style.maxHeight = wrapper.scrollHeight + "px";
    // Force reflow
    wrapper.offsetHeight;
    wrapper.style.maxHeight = WORK_GRID_MAX_HEIGHT + "px";
    wrapper.setAttribute("data-collapsed", "true");
    button.textContent = "Show More Projects";
    document.getElementById("myWork")?.scrollIntoView({ behavior: "smooth" });
  }
}
