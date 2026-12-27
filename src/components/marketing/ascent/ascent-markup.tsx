/* eslint-disable @next/next/no-img-element -- the page's runtime swaps these images and sizes them itself */
import Link from "next/link";

/**
 * The landing page's static markup: navigation, the sections and the footer.
 * Demo panels start empty; runtime.js fills and animates them. Nothing here re-renders
 * after the first paint, so the runtime can own the DOM inside these sections.
 */
export function AscentNav() {
  return (
    <>
      <header className="nav" id="nav">
        <Link className="brand" href="/" aria-label="Arovenna home"><img src="/brand/arovenna-emblem.png" alt="" /><svg viewBox="196 850 862 86" aria-hidden="true"><path d="M241,856 L248,856 L209,930 L203,930 Z M241,856 L248,856 L286,930 L274,930 Z M335,856 L346,856 L346,930 L335,930 Z M346,856 L362,856 C380,856 386,866 386,876 C386,887 379,896 362,896 L346,896 L346,891 L360,891 C371,891 375,884 375,876 C375,867 370,861 360,861 L346,861 Z M357,896 L368,896 L389,930 L377,930 Z M473,855.5 A40,37.5 0 1 0 473.01,855.5 Z M473,860.5 A29,32.5 0 1 1 472.99,860.5 Z M550,856 L562,856 L590,930 L582,930 Z M614,856 L620,856 L590,930 L583,930 Z M666,856 L677,856 L677,930 L666,930 Z M677,856 L713,856 L713,861 L677,861 Z M677,889 L703,889 L703,894 L677,894 Z M677,925 L714,925 L714,930 L677,930 Z M764,856 L770,856 L770,930 L764,930 Z M818,856 L824,856 L824,930 L818,930 Z M764,856 L776,856 L824,930 L812,930 Z M878,856 L884,856 L884,930 L878,930 Z M932,856 L938,856 L938,930 L932,930 Z M878,856 L890,856 L938,930 L926,930 Z M1010,856 L1017,856 L983,930 L977,930 Z M1010,856 L1017,856 L1051,930 L1038,930 Z" /></svg></Link>
        <nav className="links"><a href="#s2" className="hide-m">How it works</a><Link href="/login" className="hide-m">Sign In</Link>
          <button className="theme" id="theme" aria-label="Switch to light appearance"><svg className="ic-moon" viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></svg><svg className="ic-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></svg></button>
          <Link href="/signup" className="btn-o hide-m">Create Account</Link><button className="btn-o ea-nav hide-m" data-ea="nav">Get Early Access</button><Link href="/demo" className="btn-g" data-demo="">Try the Demo</Link></nav>
      </header>
    </>
  );
}

export function AscentSections() {
  return (
    <>
      {/* 1 THE ASCENT */}
      <section className="sec" id="s1" data-h="85" data-t="0,0.1"><div className="stage">
        <div className="copy hero r">
          <div className="eb">Your AI accountability partner</div>
          <h1>Turn what you want to do into <em>what you actually do.</em></h1>
          <p className="lede">Tell it what you want to get done. It plans around your real life and helps you follow through.</p>
          <div className="ctas"><Link href="/demo" className="btn-g big" data-demo="">Try the Demo &rarr;</Link><Link href="/signup" className="btn-o big">Create Your Account</Link></div>
          <p className="ea-line">The demo needs no sign-up. Not ready? <button className="ea-link" data-ea="hero">Get Early Access</button></p>
        </div>
        <div className="brandline r">Your Life. <em>In Alignment.</em></div>
        <div className="scrollhint r">Scroll to begin the ascent</div>
      </div></section>

      {/* 2 FROM INTENTION TO ACTION */}
      <section className="sec" id="s2" data-h="100" data-t="0.1,0.27"><div className="stage">
        <div className="copy r"><div className="eb">From intention to action</div>
          <h2>Say what you want. <em>Get a plan you can keep.</em></h2>
          <p className="lede">Built around your calendar, goals and energy.</p>
          <div className="chips v" id="chips2"></div></div>
        <div className="panel p2 r" id="p2">
          <div className="ph"><span className="av"><img src="/brand/arovenna-emblem.png" alt="" /></span><div><b>Arovenna</b><small>Your accountability partner</small></div><span className="tag">Example</span></div>
          <div className="p2body">
            <div className="chat"><div className="bub me" id="p2me"></div>
              <div className="status" id="p2st"><i></i><span></span></div>
              <div className="bub ai" id="p2reply"></div>
              <div className="plan" id="p2plan"></div>
              <p className="foot" id="p2foot"></p></div>
            <aside className="ctx" id="p2ctx" aria-label="What it knows (sample)"></aside>
          </div>
        </div>
      </div></section>

      {/* 5 IT ACTS */}
      <section className="sec" id="s5" data-h="85" data-t="0.27,0.44"><div className="stage">
        <div className="copy r"><div className="eb">Your calendar</div>
          <h2>It acts. <em>Only with your OK.</em></h2>
          <p className="lede">Nothing changes until you confirm.</p>
          <p className="fine">Works with Google Calendar.</p></div>
        <div className="panel p5 r" id="p5">
          <div className="p5chat"><div className="ph"><span className="av"><img src="/brand/arovenna-emblem.png" alt="" /></span><div><b>Arovenna</b><small>Connected to Google Calendar</small></div><span className="tag">Example</span></div>
            <div className="chat"><div className="bub me" id="p5me">Move my study session to tomorrow at 7.</div><div className="bub ai" id="p5reply">Tomorrow at 7 PM is open. Want me to move it?</div>
              <div className="okcard" id="p5ok"><b>Waiting for your OK</b><span>Move &ldquo;Study session&rdquo;</span><span><i>Current:</i> Today, 8:00 PM&ndash;9:00 PM</span><span><i>New:</i> Tomorrow, 7:00 PM&ndash;8:00 PM</span>
                <div className="row"><button className="b-dark" id="p5yes">✓ Confirm</button><button className="b-line" id="p5no">Cancel</button></div></div>
              <div className="result" id="p5res"></div></div></div>
          <div className="p5cal"><div className="lbl">Calendar</div><div className="calh"><span></span><span>Today</span><span className="gold">Tomorrow</span></div><div className="grid" id="p5grid"></div></div>
        </div>
      </div></section>

      {/* 6 HOW IT TALKS TO YOU: check-ins by text, in the voice you choose */}
      <section className="sec" id="s6" data-h="90" data-t="0.44,0.62"><div className="stage">
        <div className="copy r"><div className="eb">Check-ins</div>
          <h2>It checks in by text, <em>in the voice you choose.</em></h2>
          <div className="chips" id="chips6" role="radiogroup" aria-label="Accountability style"></div>
          <div className="voice"><small id="p6style">Supportive style</small><p id="p6q"></p></div></div>
        <div className="phone r" id="p6phone"><div className="pbar"><span>9:41</span><span className="pnm"><span className="av sm"><img src="/brand/arovenna-emblem.png" alt="" /></span>Arovenna</span><span></span></div><div className="thread" id="p6thread"></div><div className="plock" id="p6upd"></div></div>
      </div></section>

      {/* 7 THE BIGGER PICTURE */}
      <section className="sec" id="s7" data-h="85" data-t="0.62,0.75"><div className="stage">
        <div className="copy r"><div className="eb">Health</div>
          <h2>It sees <em>the bigger picture.</em></h2>
          <p className="lede">Sleep and activity from Apple Health or Health Connect shape the plan.</p></div>
        <div className="panel p7 r" id="p7">
          <div className="sample">Sample data</div>
          <div className="ins">
            <div className="card in"><div className="lbl">Sleep</div><div className="num">5h 12m</div><div className="warn">2 hours under your usual</div></div>
            <div className="card in"><div className="lbl">This morning</div><div className="mid">Booked 8:00 &ndash; 12:00</div><div className="sub">Workout planned at 7:00 AM</div></div>
            <div className="card in"><div className="lbl">Goal</div><div className="mid">Work out 3&times;/week</div><div className="bar"><i style={{ width: "67%" }}></i></div><div className="sub">2 of 3 &middot; Free after 5:30 PM today</div></div>
          </div>
          <div className="arrow" id="p7arr"></div>
          <div className="card sug" id="p7sug"><div className="lbl gold">Example &middot; Arovenna suggests</div><p>Short night, packed morning. Move your workout to 6 PM? You&rsquo;re free after 5:30.</p><div className="row"><span className="b-gold">Move to 6:00 PM</span><span className="b-line">Keep 7:00 AM</span></div></div>
          <div className="disc"><span>Made-up figures. Only what you choose to share. Not medical advice.</span></div>
        </div>
      </div></section>

      {/* 8 EXPERIENCE AROVENNA */}
      <section className="sec" id="s8" data-h="85" data-t="0.75,0.86"><div className="stage">
        <div className="copy r"><div className="eb">The demo</div>
          <h2>Try it now. <em>No sign-up.</em></h2>
          <p className="lede">A full sample account, ready in one click.</p>
          <div className="ctas"><Link className="btn-g huge" id="demoBtn" href="/demo">▶  Try the Demo</Link><span className="note">Sample data, reset any time.</span></div></div>
        <div className="shots r" id="p8">
          <div className="tabs" id="p8tabs"></div>
          <div className="desk"><img id="p8d" alt="The Arovenna app with a sample week" /></div>
          <div className="mob"><img id="p8m" alt="" /></div>
          <span className="tag over">The real app &middot; sample data</span>
        </div>
      </div></section>

      {/* 9 THE SUMMIT */}
      <section className="sec" id="s9" data-h="100" data-t="0.86,1"><div className="stage">
        <div className="copy summit r">
          <h2 className="huge-h">Your Life. <em>In Alignment.</em></h2>
          <p className="lede">Stop keeping your life in your head.</p>
          <div className="ctas c"><Link href="/signup" className="btn-g big">Create Your Account &rarr;</Link><Link href="/demo" className="btn-o big" data-demo="">Try the Demo</Link></div>
          <div className="ea-card"><b>Get Early Access</b><p>Hear first when Arovenna launches.</p><button className="btn-o" data-ea="summit">Get Early Access</button></div></div>
      </div></section>
      <footer className="foot-band"><div className="fi"><span className="brand sm"><img src="/brand/arovenna-emblem.png" alt="" /><span>&copy; 2026 Arovenna</span></span>
        <span className="fl"><Link href="/demo" data-demo="">Demo</Link><Link href="/early-access">Early access</Link><Link href="/login">Sign in</Link><Link href="/signup">Create account</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/subscriptions">Subscription &amp; Refunds</Link><Link href="/cookies">Cookie Policy</Link><Link href="/accessibility">Accessibility</Link><Link href="/privacy-requests">Data Deletion &amp; Privacy Requests</Link></span></div>
        <p className="proto">Mountain elevation data: Mapzen / AWS Terrain Tiles, containing SRTM (NASA) and EU-DEM (Copernicus) data. Moon surface: NASA imagery. Rock and meadow surfaces: Poly Haven (CC0).</p></footer>
    </>
  );
}
