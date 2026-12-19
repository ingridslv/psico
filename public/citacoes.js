const carousel = document.querySelector('#citacoes');
const quotes = carousel.querySelectorAll('figure');
const [previous, next] = carousel.querySelectorAll('button');
let current = 0;

function move(direction) {
  quotes[current].setAttribute('aria-hidden', 'true');
  current = (current + direction + quotes.length) % quotes.length;
  quotes[current].removeAttribute('aria-hidden');
  carousel.querySelector('span').textContent = (current + 1) + ' / ' + quotes.length;
}

previous.onclick = () => move(-1);
next.onclick = () => move(1);
carousel.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft') move(-1);
  if (event.key === 'ArrowRight') move(1);
});

let start;
carousel.addEventListener('touchstart', event => { start = event.touches[0]; });
carousel.addEventListener('touchend', event => {
  if (!start) return;
  const end = event.changedTouches[0];
  const dx = end.clientX - start.clientX;
  if (Math.abs(dx) > Math.max(50, Math.abs(end.clientY - start.clientY))) move(dx < 0 ? 1 : -1);
  start = null;
});
