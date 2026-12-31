import { findCase } from '../data/cases';
import { RULES } from './classify';

const DELTAS = ['positive', 'zero', 'negative'] as const;
const PRICES = ['up', 'flat', 'down'] as const;
const VOLUMES = ['strong', 'medium', 'weak'] as const;

// Thứ tự: delta*9 + giá*3 + volume. Sinh từ bảng case của app nên không lệch nhau.
const CASES = DELTAS.flatMap((d) => PRICES.flatMap((p) => VOLUMES.map((v) => findCase(d, p, v))));

/** Một script cho cả hai việc: bảng trên biểu đồ (không tốn lượt MCP) và số liệu cho Claude. */
export const PINE_SCRIPT = `//@version=6
indicator("Orderflow 5p", overlay = true)
import TradingView/ta/10 as tvta

[_o, _h, _l, delta] = tvta.requestVolumeDelta("1")
avgVol = ta.sma(volume, 20)
body = close - open
avgBody = ta.sma(math.abs(body), 20)

share = volume > 0 ? delta / volume : 0.0
ratio = volume / avgVol
d = math.abs(share) < ${RULES.zeroDelta} ? 1 : share > 0 ? 0 : 2
p = body == 0 or math.abs(body) < ${RULES.flatBody} * avgBody ? 1 : body > 0 ? 0 : 2
v = ratio >= ${RULES.strongVolume} ? 0 : ratio < ${RULES.weakVolume} ? 2 : 1
idx = d * 9 + p * 3 + v

ids = array.from(${CASES.map((c) => c.id).join(', ')})
texts = array.from(${CASES.map((c) => JSON.stringify(c.verdict)).join(', ')})
caseId = ids.get(idx)

plot(open, "open", display = display.data_window)
plot(close, "close", display = display.data_window)
plot(volume, "volume", display = display.data_window)
plot(delta, "delta", display = display.data_window)
plot(avgVol, "avgVolume", display = display.data_window)
plot(avgBody, "avgBody", display = display.data_window)
plot(caseId, "case", display = display.data_window)

var table t = table.new(position.top_right, 5, 7, bgcolor = color.new(#10141c, 10), border_width = 1)
cell(col, row, txt) =>
    table.cell(t, col, row, txt, text_color = color.white, text_size = size.small)
if barstate.islast
    cell(0, 0, "Giờ VN")
    cell(1, 0, "Δ%")
    cell(2, 0, "Vol x")
    cell(3, 0, "Case")
    cell(4, 0, "Nghiêng về")
    for i = 1 to 6
        cell(0, i, str.format_time(time[i], "HH:mm", "Asia/Ho_Chi_Minh"))
        cell(1, i, str.tostring(share[i] * 100, "#"))
        cell(2, i, str.tostring(ratio[i], "#.#"))
        cell(3, i, str.tostring(caseId[i]))
        cell(4, i, texts.get(idx[i]))
`;
