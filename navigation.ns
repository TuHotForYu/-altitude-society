
const altitudeNavigation = [
    { name: "The Society", url: "index.html#society" },
    { name: "The Fleet", url: "fleet.html" },
    { name: "Inside ALTITUDE", url: "interior.html" }
];

document.querySelectorAll("[data-navigation]").forEach(nav => {
    altitudeNavigation.forEach(item => {
        const link = document.createElement("a");
        link.href = item.url;
        link.textContent = item.name;
        nav.appendChild(link);
    });
});
