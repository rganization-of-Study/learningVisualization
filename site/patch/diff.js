/*
 * Unified diff: поиск самого длинного общего блока строк с рекурсией
 * (близко к difflib), контекст 3 строки и заголовки файлов/переименований.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(require("./text.js"), require("./constants.js"));
  } else {
    var parts = root.LEARNING_PATCH_PARTS || (root.LEARNING_PATCH_PARTS = {});
    parts.diff = factory(parts.text, parts.constants);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (text, constants) {
  "use strict";

  var hasOwn = text.hasOwn;
  var normalizeCode = text.normalizeCode;
  var DIFF_CONTEXT = constants.DIFF_CONTEXT;

  // ---------------------------------------------------------------------
  // Unified diff: сопоставление строк по алгоритму, близкому к difflib
  // (самый длинный общий блок + рекурсия), с контекстом 3 строки.
  // ---------------------------------------------------------------------

  function splitTextLines(value) {
    var source = normalizeCode(value);
    if (source === "") {
      return { lines: [], finalNewline: false };
    }
    var finalNewline = source.charAt(source.length - 1) === "\n";
    var lines = source.split("\n");
    if (finalNewline) {
      lines.pop();
    }
    return { lines: lines, finalNewline: finalNewline };
  }

  // Ищет самый длинный общий непрерывный блок в диапазонах.
  function longestMatch(a, a0, a1, b, b0, b1) {
    var n = a1 - a0;
    var m = b1 - b0;
    if (n <= 0 || m <= 0) {
      return null;
    }
    var positions = {};
    var index;
    for (index = b0; index < b1; index += 1) {
      var line = b[index];
      if (!hasOwn(positions, line)) {
        positions[line] = [];
      }
      positions[line].push(index);
    }
    var popular = {};
    if (m >= 200) {
      var max = Math.floor(m / 100) + 1;
      Object.keys(positions).forEach(function (key) {
        if (positions[key].length > max) {
          popular[key] = true;
        }
      });
    }
    var best = { i: a0, j: b0, size: 0 };
    var previous = {};
    for (index = a0; index < a1; index += 1) {
      line = a[index];
      var current = {};
      if (!popular[line] && hasOwn(positions, line)) {
        var list = positions[line];
        for (var k = 0; k < list.length; k += 1) {
          var j = list[k];
          var length = (previous[j - 1] || 0) + 1;
          current[j] = length;
          if (length > best.size) {
            best = { i: index - length + 1, j: j - length + 1, size: length };
          }
        }
      }
      previous = current;
    }
    return best.size ? best : null;
  }

  function diffOps(a, b) {
    var ops = [];
    var stack = [{ a0: 0, a1: a.length, b0: 0, b1: b.length }];
    while (stack.length) {
      var range = stack.pop();
      if (range.match) {
        for (var offset = 0; offset < range.size; offset += 1) {
          ops.push({ type: "equal", text: a[range.i + offset] });
        }
        continue;
      }
      if (range.a0 >= range.a1 && range.b0 >= range.b1) {
        continue;
      }
      if (range.a0 >= range.a1) {
        for (var add = range.b0; add < range.b1; add += 1) {
          ops.push({ type: "add", text: b[add] });
        }
        continue;
      }
      if (range.b0 >= range.b1) {
        for (var del = range.a0; del < range.a1; del += 1) {
          ops.push({ type: "del", text: a[del] });
        }
        continue;
      }
      var match = longestMatch(a, range.a0, range.a1, b, range.b0, range.b1);
      if (!match) {
        for (var remove = range.a0; remove < range.a1; remove += 1) {
          ops.push({ type: "del", text: a[remove] });
        }
        for (var insert = range.b0; insert < range.b1; insert += 1) {
          ops.push({ type: "add", text: b[insert] });
        }
        continue;
      }
      stack.push({
        a0: match.i + match.size,
        a1: range.a1,
        b0: match.j + match.size,
        b1: range.b1,
      });
      stack.push({ match: true, i: match.i, size: match.size });
      stack.push({
        a0: range.a0,
        a1: match.i,
        b0: range.b0,
        b1: match.j,
      });
    }
    return ops;
  }

  // Unified diff одного файла без строки `diff --git`. Возвращает
  // {text, additions, deletions} либо null, если файлы совпадают.
  function unifiedDiff(oldText, newText) {
    var oldFile = splitTextLines(oldText);
    var newFile = splitTextLines(newText);
    var ops = diffOps(oldFile.lines, newFile.lines);
    if (
      oldFile.finalNewline !== newFile.finalNewline &&
      oldFile.lines.length &&
      newFile.lines.length &&
      oldFile.lines[oldFile.lines.length - 1] ===
        newFile.lines[newFile.lines.length - 1]
    ) {
      // Отличается только перевод строки в конце файла: показываем
      // последнюю строку как изменённую, иначе патч её потеряет.
      for (var last = ops.length - 1; last >= 0; last -= 1) {
        if (ops[last].type === "equal") {
          ops.splice(
            last,
            1,
            { type: "del", text: ops[last].text },
            { type: "add", text: ops[last].text }
          );
          break;
        }
      }
    }
    var hasChanges = ops.some(function (op) {
      return op.type !== "equal";
    });
    if (!hasChanges) {
      return null;
    }
    var aLine = 0;
    var bLine = 0;
    ops.forEach(function (op) {
      op.aLine = aLine + 1;
      op.bLine = bLine + 1;
      if (op.type === "equal") {
        aLine += 1;
        bLine += 1;
      } else if (op.type === "del") {
        aLine += 1;
      } else {
        bLine += 1;
      }
    });
    var changeIndexes = [];
    ops.forEach(function (op, index) {
      if (op.type !== "equal") {
        changeIndexes.push(index);
      }
    });
    var groups = [];
    var pointer = 0;
    while (pointer < changeIndexes.length) {
      var start = changeIndexes[pointer];
      var end = start;
      var next = pointer + 1;
      while (next < changeIndexes.length) {
        var equalCount = 0;
        for (var scan = end + 1; scan < changeIndexes[next]; scan += 1) {
          if (ops[scan].type === "equal") {
            equalCount += 1;
          }
        }
        if (equalCount > DIFF_CONTEXT * 2) {
          break;
        }
        end = changeIndexes[next];
        next += 1;
      }
      var from = start;
      var context = 0;
      while (from > 0 && context < DIFF_CONTEXT) {
        if (ops[from - 1].type !== "equal") {
          break;
        }
        from -= 1;
        context += 1;
      }
      var to = end;
      context = 0;
      while (to + 1 < ops.length && context < DIFF_CONTEXT) {
        if (ops[to + 1].type !== "equal") {
          break;
        }
        to += 1;
        context += 1;
      }
      groups.push({ from: from, to: to });
      pointer = next;
    }
    var output = [];
    var additions = 0;
    var deletions = 0;
    groups.forEach(function (group) {
      var first = ops[group.from];
      var aCount = 0;
      var bCount = 0;
      for (var index = group.from; index <= group.to; index += 1) {
        if (ops[index].type !== "add") {
          aCount += 1;
        }
        if (ops[index].type !== "del") {
          bCount += 1;
        }
      }
      var aStart = aCount ? first.aLine : first.aLine - 1;
      var bStart = bCount ? first.bLine : first.bLine - 1;
      output.push(
        "@@ -" + aStart + "," + aCount + " +" + bStart + "," + bCount + " @@\n"
      );
      for (var position = group.from; position <= group.to; position += 1) {
        var op = ops[position];
        var prefix = op.type === "equal" ? " " : op.type === "del" ? "-" : "+";
        output.push(prefix + op.text + "\n");
        if (op.type === "add") {
          additions += 1;
        } else if (op.type === "del") {
          deletions += 1;
        }
        var oldMissing =
          !oldFile.finalNewline &&
          (op.type === "equal" || op.type === "del") &&
          op.aLine === oldFile.lines.length;
        var newMissing =
          !newFile.finalNewline &&
          (op.type === "equal" || op.type === "add") &&
          op.bLine === newFile.lines.length;
        if (oldMissing || newMissing) {
          output.push("\\ No newline at end of file\n");
        }
      }
    });
    return {
      text: output.join(""),
      additions: additions,
      deletions: deletions,
    };
  }

  function filePatch(path, status, oldText, newText, from) {
    var diff = unifiedDiff(oldText, newText);
    if (!diff && !from) {
      return null;
    }
    if (from) {
      // `git am` понимает переименование и без hunks, если указан
      // similarity index; при изменённом содержимом hunks идут после
      // rename from/to (проверено на git apply и git am).
      var renameHeader = "diff --git a/" + from + " b/" + path + "\n";
      if (!diff) {
        return {
          path: path,
          status: status,
          additions: 0,
          deletions: 0,
          patch:
            renameHeader +
            "similarity index 100%\n" +
            "rename from " + from + "\n" +
            "rename to " + path + "\n",
        };
      }
      return {
        path: path,
        status: status,
        additions: diff.additions,
        deletions: diff.deletions,
        patch:
          renameHeader +
          "rename from " + from + "\n" +
          "rename to " + path + "\n" +
          "--- a/" + from + "\n" +
          "+++ b/" + path + "\n" +
          diff.text,
      };
    }
    var header = "diff --git a/" + path + " b/" + path + "\n";
    if (status === "added") {
      header += "new file mode 100644\n";
    } else if (status === "deleted") {
      header += "deleted file mode 100644\n";
    }
    header += "--- " + (status === "added" ? "/dev/null" : "a/" + path) + "\n";
    header += "+++ " + (status === "deleted" ? "/dev/null" : "b/" + path) + "\n";
    return {
      path: path,
      status: status,
      additions: diff.additions,
      deletions: diff.deletions,
      patch: header + diff.text,
    };
  }

  return {
    unifiedDiff: unifiedDiff,
    filePatch: filePatch,
  };

});
