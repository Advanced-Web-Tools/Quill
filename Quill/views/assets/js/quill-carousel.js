(() => {
    'use strict';

    const rootSelector = '[data-quill-carousel]';
    const copySelector = '[data-quill-carousel-copy]';
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
    const wrap = (value, size) => ((value % size) + size) % size;

    function numeric(value, fallback, min, max) {
        const number = Number(value);
        return Number.isFinite(number) && number >= min && number <= max ? number : fallback;
    }

    function copySlide(slide) {
        const copy = slide.cloneNode(true);
        copy.querySelectorAll(copySelector).forEach(element => element.remove());
        copy.dataset.quillCarouselCopy = '';
        copy.setAttribute('aria-hidden', 'true');
        copy.inert = true;
        copy.removeAttribute('id');
        copy.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'));
        if (copy.matches('[autoplay]')) copy.removeAttribute('autoplay');
        copy.querySelectorAll('[autoplay]').forEach(element => element.removeAttribute('autoplay'));
        return copy;
    }

    class Lane {
        constructor(element, root, index, wake) {
            this.element = element;
            this.vertical = root.dataset.quillCarousel === 'vertical';
            this.sign = !this.vertical && getComputedStyle(element).direction === 'rtl' ? -1 : 1;
            this.loop = (element.dataset.quillCarouselLoop || root.dataset.quillCarouselLoop) === 'on';
            const mode = element.dataset.quillCarouselPlayback || root.dataset.quillCarouselPlayback;
            this.mode = ['timed', 'continuous'].includes(mode) ? mode : 'manual';
            this.direction = element.dataset.quillCarouselDirection === 'reverse' ? -1 : 1;
            this.interval = numeric(element.dataset.quillCarouselInterval, 4, 1, 60) * 1000;
            this.speed = numeric(element.dataset.quillCarouselSpeed, 40, 5, 300);
            this.slides = [...element.children].filter(slide => !slide.matches(copySelector));
            this.wake = wake;
            this.copies = [];
            this.starts = [];
            this.origin = 0;
            this.period = 0;
            this.remainder = 0;
            this.motion = null;
            this.nextAt = 0;
            this.firstLayout = true;
            if (!element.hasAttribute('aria-label')) element.setAttribute('aria-label', `Carousel ${this.vertical ? 'column' : 'row'} ${index + 1}`);
            element.setAttribute('role', 'group');
            if (!element.hasAttribute('tabindex')) element.tabIndex = 0;
            element.addEventListener('scroll', () => {
                this.normalize();
                this.wake();
            }, { passive: true });
            if (!this.slides.length) return;
            this.layout();
            const observer = new ResizeObserver(() => this.layout());
            observer.observe(element);
            for (const slide of this.slides) observer.observe(slide);
        }

        get viewport() { return this.vertical ? this.element.clientHeight : this.element.clientWidth; }
        get limit() {
            return this.vertical
                ? this.element.scrollHeight - this.element.clientHeight
                : this.element.scrollWidth - this.element.clientWidth;
        }
        get position() { return this.vertical ? this.element.scrollTop : this.element.scrollLeft * this.sign; }

        write(position) {
            const value = this.period ? this.origin + wrap(position - this.origin, this.period) : clamp(position, 0, this.limit);
            this.element.scrollTo(this.vertical ? { top: value, behavior: 'instant' } : { left: value * this.sign, behavior: 'instant' });
        }

        normalize() {
            const current = this.position;
            if (this.period && (current < this.origin - 1 || current > this.origin + this.period + 1)) this.write(current);
        }

        edge(slide) {
            const bounds = slide.getBoundingClientRect();
            return this.vertical ? bounds.top : (this.sign === 1 ? bounds.left : -bounds.right);
        }

        layout() {
            const sizes = [this.viewport, ...this.slides.map(slide => this.vertical ? slide.offsetHeight : slide.offsetWidth)];
            if (this.sizes && sizes.every((size, index) => size === this.sizes[index])) return;
            if (!sizes[0] || !sizes.slice(1).some(Boolean)) return;
            this.sizes = sizes;
            const offset = this.position - this.origin;
            const original = this.slides[0];
            for (const copy of this.copies) copy.remove();
            this.copies = [];
            this.period = 0;
            if (this.loop) {
                const group = () => this.slides.map(copySlide);
                const following = group();
                this.element.append(...following);
                const period = this.edge(following[0]) - this.edge(original);
                const repeats = period > 0 ? Math.ceil(this.viewport / period) : Infinity;
                if (repeats <= 6) {
                    const before = Array.from({ length: repeats }, group).flat();
                    const after = Array.from({ length: repeats - 1 }, group).flat();
                    this.element.prepend(...before);
                    this.element.append(...after);
                    this.copies = [...before, ...following, ...after];
                    this.period = period;
                } else following.forEach(copy => copy.remove());
            }

            const bounds = this.element.getBoundingClientRect();
            const viewportEdge = this.vertical ? bounds.top + this.element.clientTop
                : this.sign === 1 ? bounds.left + this.element.clientLeft : -bounds.right + this.element.offsetWidth - this.element.clientWidth - this.element.clientLeft;
            this.origin = this.period ? Math.round(this.position + this.edge(original) - viewportEdge) : 0;
            this.starts = this.slides.map(slide => clamp(Math.round(this.position + this.edge(slide) - viewportEdge), 0, this.limit));
            this.motion = null;
            const initial = this.firstLayout && this.mode !== 'manual' && this.direction < 0 && !this.period ? this.limit : this.origin + offset;
            this.firstLayout = false;
            this.write(initial);
            this.wake();
        }

        canAdvance(direction) {
            return !!this.period || (direction > 0 ? this.position < this.limit - 1 : this.position > 1);
        }

        step(direction, time, automatic = false) {
            if (!this.canAdvance(direction)) return;
            const from = this.position;
            const end = this.period ? this.starts[0] + this.period : this.limit;
            const start = this.period ? this.starts.at(-1) - this.period : 0;
            const target = direction > 0 ? this.starts.find(value => value > from + 1) ?? end
                : this.starts.findLast(value => value < from - 1) ?? start;
            if (reducedMotion.matches) { this.write(target); return; }
            this.motion = { from, target, time, automatic };
        }

        update(time, delta, autoplay) {
            if (this.motion?.automatic && !autoplay) this.motion = null;
            if (this.motion) {
                const { from, target, time: start } = this.motion;
                const progress = clamp((time - start) / 320, 0, 1);
                this.write(from + (target - from) * (1 - (1 - progress) ** 3));
                if (progress < 1) return time;
                this.motion = null;
            }
            if (!autoplay || this.mode === 'manual') { this.nextAt = 0; return Infinity; }
            if (!this.canAdvance(this.direction)) return Infinity;
            if (this.mode === 'continuous') {
                this.remainder += this.speed * delta / 1000;
                const whole = Math.floor(this.remainder);
                if (whole) {
                    this.remainder -= whole;
                    this.write(this.position + whole * this.direction);
                }
                return time;
            }
            if (!this.nextAt) this.nextAt = time + this.interval;
            if (time >= this.nextAt) {
                this.step(this.direction, time, true);
                this.nextAt = time + this.interval;
                return time;
            }
            return this.nextAt;
        }
    }

    function mount(root) {
        const tracks = root.querySelector(':scope > [data-quill-carousel-tracks]');
        if (!tracks) return;
        let frame = 0, timer = 0, last = 0;
        let visible = false, hovered = false, focusPaused = false, paused = false;
        const wake = () => {
            clearTimeout(timer);
            if (!frame) frame = requestAnimationFrame(tick);
        };
        const lanes = [...tracks.children].filter(element => element.hasAttribute('data-quill-carousel-lane'))
            .map((element, index) => new Lane(element, root, index, wake));
        const navigation = root.querySelector(':scope > [data-quill-carousel-nav]');
        const previous = navigation?.querySelector('[data-quill-carousel-action="previous"]');
        const next = navigation?.querySelector('[data-quill-carousel-action="next"]');
        const pause = navigation?.querySelector('[data-quill-carousel-action="pause"]');
        const auto = lanes.some(lane => lane.mode !== 'manual' && lane.slides.length);
        const arrows = root.dataset.quillCarouselButtons !== 'off';

        function tick(time) {
            frame = 0;
            const playing = auto && visible && !document.hidden && !hovered && !focusPaused && !paused && !reducedMotion.matches;
            const delta = last ? Math.min(50, time - last) : 0;
            const deadlines = lanes.map(lane => lane.update(time, delta, playing));
            const earliest = Math.min(...deadlines);
            for (const [button, direction] of [[previous, -1], [next, 1]]) {
                if (!button) continue;
                const disabled = !lanes.some(lane => lane.canAdvance(direction));
                if (button.disabled !== disabled) button.disabled = disabled;
            }
            const hidePause = !auto || reducedMotion.matches;
            if (pause && pause.hidden !== hidePause) pause.hidden = hidePause;
            last = earliest <= time ? time : 0;
            if (earliest <= time) wake();
            else if (Number.isFinite(earliest)) timer = setTimeout(wake, earliest - time);
        }

        for (const [button, direction] of [[previous, -1], [next, 1]]) {
            if (!button) continue;
            button.hidden = !arrows;
            button.addEventListener('click', () => {
                const time = performance.now();
                for (const lane of lanes) {
                    lane.step(direction, time);
                    lane.nextAt = time + lane.interval;
                }
                wake();
            });
        }
        if (pause) {
            pause.setAttribute('aria-pressed', 'false');
            pause.addEventListener('click', () => {
                paused = !paused;
                focusPaused = false;
                pause.setAttribute('aria-pressed', String(paused));
                wake();
            });
        }
        root.addEventListener('pointerenter', () => { hovered = true; wake(); });
        root.addEventListener('pointerleave', () => { hovered = false; wake(); });
        root.addEventListener('focusin', () => { focusPaused = true; wake(); });
        root.addEventListener('focusout', event => {
            if (!root.contains(event.relatedTarget)) { focusPaused = false; wake(); }
        });
        document.addEventListener('visibilitychange', wake);
        reducedMotion.addEventListener('change', wake);
        new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); }).observe(root);
        root.dataset.quillCarouselReady = '';
        wake();
    }

    for (const root of document.querySelectorAll(rootSelector)) {
        if (!root.closest(copySelector) && !root.hasAttribute('data-quill-carousel-ready')) mount(root);
    }
})();
