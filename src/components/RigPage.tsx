import { AMP_OPTIONS, GUITAR_OPTIONS, PEDAL_OPTIONS } from '../data/gear';
import type { PedalCategoryId, UserGear } from '../types';

interface RigPageProps {
  userGear: UserGear;
  onUpdateGear: (next: UserGear) => void;
  onDone: () => void;
}

export function RigPage({ userGear, onUpdateGear, onDone }: RigPageProps) {
  const togglePedal = (pedalId: PedalCategoryId) => {
    const exists = userGear.ownedPedals.includes(pedalId);
    const ownedPedals = exists
      ? userGear.ownedPedals.filter((p) => p !== pedalId)
      : [...userGear.ownedPedals, pedalId];
    onUpdateGear({ ...userGear, ownedPedals });
  };

  return (
    <div className="page-stage" style={{ display: 'grid', gap: 18 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h2 className="page-title">My Rig</h2>
          <p className="page-caption">
            Tell ToneTune what you already own so coaching avoids unnecessary pedal purchases.
          </p>
        </div>

        <button type="button" className="btn btn-primary" onClick={onDone}>
          Done
        </button>
      </div>

      <section>
        <p className="section-label">Guitar, Amp &amp; Room</p>
        <div className="grouped-card">
          <div className="setting-row">
            <div>
              <div className="row-title">Guitar &amp; Pickups</div>
              <div className="row-sub">
                {GUITAR_OPTIONS.find((g) => g.id === userGear.guitarType)?.description}
              </div>
            </div>
            <select
              className="setting-select"
              aria-label="Guitar and pickups"
              value={userGear.guitarType}
              onChange={(e) =>
                onUpdateGear({ ...userGear, guitarType: e.target.value as UserGear['guitarType'] })
              }
            >
              {GUITAR_OPTIONS.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          <div className="setting-row">
            <div>
              <div className="row-title">Amplifier</div>
              <div className="row-sub">
                {AMP_OPTIONS.find((a) => a.id === userGear.ampType)?.voicingHint}
              </div>
            </div>
            <select
              className="setting-select"
              aria-label="Amplifier"
              value={userGear.ampType}
              onChange={(e) =>
                onUpdateGear({ ...userGear, ampType: e.target.value as UserGear['ampType'] })
              }
            >
              {AMP_OPTIONS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>

          <div className="setting-row">
            <div>
              <div className="row-title">Audio Input</div>
              <div className="row-sub">Phone/Mac mic vs. direct USB interface</div>
            </div>
            <select
              className="setting-select"
              aria-label="Audio input"
              value={userGear.inputMethod}
              onChange={(e) =>
                onUpdateGear({
                  ...userGear,
                  inputMethod: e.target.value as UserGear['inputMethod'],
                })
              }
            >
              <option value="phone-mic">Phone / Laptop Mic</option>
              <option value="usb-interface">USB Audio Interface</option>
            </select>
          </div>

          <div className="setting-row">
            <div>
              <div className="row-title">Volume Level</div>
              <div className="row-sub">Applies Fletcher-Munson quiet-room compensation</div>
            </div>
            <select
              className="setting-select"
              aria-label="Volume level"
              value={userGear.practiceVolume}
              onChange={(e) =>
                onUpdateGear({
                  ...userGear,
                  practiceVolume: e.target.value as UserGear['practiceVolume'],
                })
              }
            >
              <option value="bedroom">Bedroom / Quiet</option>
              <option value="rehearsal">Loud / Rehearsal</option>
            </select>
          </div>
        </div>
      </section>

      <section>
        <p className="section-label">Owned Pedals ({userGear.ownedPedals.length})</p>
        <div className="grouped-card">
          {PEDAL_OPTIONS.map((p) => {
            const on = userGear.ownedPedals.includes(p.id);
            return (
              <div key={p.id} className="setting-row">
                <div>
                  <div className="row-title">{p.name}</div>
                  <div className="row-sub">{p.roleSummary}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={p.name}
                  className={`switch-btn ${on ? 'on' : ''}`}
                  onClick={() => togglePedal(p.id)}
                >
                  <span className="switch-knob" />
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
