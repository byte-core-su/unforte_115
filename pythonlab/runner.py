"""Shared browser / local verification runner. Executes each case in fresh globals."""
import ast
import builtins
import contextlib
import io
import json
import math
import sys
import traceback


class _LabOutput(io.StringIO):
    def write(self, value):
        if self.tell() + len(value) > 20000:
            raise RuntimeError("輸出超過 20,000 字，請檢查迴圈或縮小資料範圍。")
        return super().write(value)


def _lab_value_matches(actual, expected):
    if expected is None:
        return actual is None
    if isinstance(expected, (int, float)) and not isinstance(expected, bool):
        return isinstance(actual, (int, float)) and not isinstance(actual, bool) and math.isfinite(actual) and math.isclose(actual, expected, rel_tol=1e-9, abs_tol=1e-12)
    return type(actual) is type(expected) and actual == expected


class _LabStop(BaseException):
    """逐行紀錄夠長了，停在這裡；停不下來的迴圈也能看到前面幾輪。"""


class _LabTrace:
    """逐行執行的紀錄：每執行完一行，記下位置、變數和目前的輸出長度。"""
    LIMIT = 300

    def __init__(self, output):
        self.output = output
        self.steps = []
        self.full = False
        self.waiting = None

    @staticmethod
    def scope(frame):
        name = frame.f_code.co_name
        return "" if name == "<module>" else name

    def variables(self, frame):
        values = {}
        for name, value in list(frame.f_locals.items()):
            if name.startswith("_") or callable(value) or type(value).__name__ == "module":
                continue
            try:
                text = repr(value)
            except Exception:
                text = "（無法顯示）"
            values[name] = text if len(text) <= 80 else text[:77] + "..."
        return values

    def finish(self, frame):
        """上一行剛執行完，補上它執行後的樣子。"""
        if self.waiting is None:
            return
        step, owner = self.waiting
        self.waiting = None
        if frame is not owner:
            step["call"] = frame.f_code.co_name
        step["vars"] = self.variables(owner)
        step["out"] = self.output.tell()
        self.steps.append(step)
        if len(self.steps) >= self.LIMIT:
            self.full = True
            sys.settrace(None)
            raise _LabStop()

    def __call__(self, frame, event, arg):
        if self.full or frame.f_code.co_filename != "student.py":
            return None
        if event == "line":
            self.finish(frame)
            self.waiting = ({"line": frame.f_lineno, "scope": self.scope(frame)}, frame)
        elif event == "return":
            self.finish(frame)
            caller = frame.f_back
            if self.scope(frame) and caller and caller.f_code.co_filename == "student.py":
                self.waiting = ({"line": caller.f_lineno, "scope": self.scope(caller), "back": frame.f_code.co_name}, caller)
        return self


def _lab_run(code, input_text="", probe="", calls=None, trace=False):
    output = _LabOutput()
    print_calls = []
    print_count = 0
    call_results = []
    lines = iter(input_text.replace("\r\n", "\n").split("\n") if input_text else [])

    def read_input(prompt=""):
        if prompt:
            output.write(str(prompt))
        try:
            return next(lines)
        except StopIteration:
            raise EOFError("輸入資料不足：每次 input() 需要一行，請補齊資料或檢查停止條件。") from None

    local_builtins = dict(vars(builtins))
    local_builtins["input"] = read_input

    def tracked_print(*values, **kwargs):
        nonlocal print_count
        print_count += 1
        if len(print_calls) < 20:
            print_calls.append({"args": len(values), "keywords": list(kwargs)})
        return builtins.print(*values, **kwargs)

    local_builtins["print"] = tracked_print
    namespace = {"__name__": "__main__", "__builtins__": local_builtins}
    error = None
    tracer = _LabTrace(output) if trace else None
    with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):
        try:
            compiled = compile(code, "student.py", "exec")
            if tracer:
                sys.settrace(tracer)
            try:
                exec(compiled, namespace)
            finally:
                if tracer:
                    sys.settrace(None)
            if probe:
                exec(compile(probe, "test.py", "exec"), namespace)
            for call in calls or []:
                expected = call["expected"]
                actual_text = ""
                passed = False
                try:
                    function = namespace.get(call["function"])
                    if not callable(function):
                        raise NameError("請定義 " + call["function"] + " 函式。")
                    actual = function(*call["args"])
                    actual_text = repr(actual)[:500]
                    passed = _lab_value_matches(actual, expected)
                except Exception as exc:
                    actual_text = type(exc).__name__ + ": " + str(exc)[:500]
                call_results.append({"function": call["function"], "args": call["args"], "expected": repr(expected), "actual": actual_text, "passed": passed})
        except _LabStop:
            pass
        except BaseException as exc:
            frames = traceback.extract_tb(exc.__traceback__)
            student_frames = [frame for frame in frames if frame.filename == "student.py"]
            line = getattr(exc, "lineno", None) or (student_frames[-1].lineno if student_frames else None)
            error = {"type": type(exc).__name__, "message": str(exc)[:1500], "line": line}
    result = {"output": output.getvalue(), "error": error, "printCalls": print_calls, "printCount": print_count, "callResults": call_results}
    if tracer:
        result["steps"] = tracer.steps
        result["truncated"] = tracer.full
    return result


def _lab_normalize(text):
    text = text.replace("\r\n", "\n")
    # print 的最後一次換行可省略；其他空格、空行與輸出順序均需符合題目。
    return text[:-1] if text.endswith("\n") else text


def _lab_matches(actual, case):
    actual = _lab_normalize(actual)
    expected = _lab_normalize(case["expected"])
    if not case.get("numeric"):
        return actual == expected
    a = actual.split("\n")
    b = expected.split("\n")
    if len(a) != len(b):
        return False
    for x, y in zip(a, b):
        try:
            target = float(y)
        except ValueError:
            if x != y:
                return False
            continue
        try:
            value = float(x)
        except ValueError:
            return False
        if not math.isfinite(value) or not math.isfinite(target) or not math.isclose(value, target, rel_tol=1e-9, abs_tol=1e-12):
            return False
    return True


def _lab_dispatch(request_json):
    request = json.loads(request_json)
    code = request["code"]
    if request["action"] == "trace":
        return json.dumps(_lab_run(code, request.get("input", ""), trace=True), ensure_ascii=False)
    if request["action"] == "run":
        return json.dumps(_lab_run(code, request.get("input", "")), ensure_ascii=False)
    results = []
    try:
        tree = ast.parse(code)
        nodes = [type(node).__name__ for node in ast.walk(tree)]
        if any(isinstance(node, ast.ListComp) or (isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == "list") for node in ast.walk(tree)):
            nodes.append("List")
        if any(isinstance(node, ast.DictComp) or (isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == "dict") for node in ast.walk(tree)):
            nodes.append("Dict")
        nested_for = any(isinstance(node, ast.For) and any(isinstance(child, ast.For) for statement in node.body for child in ast.walk(statement)) for node in ast.walk(tree))
    except SyntaxError:
        nodes = []
        nested_for = False
    for case in request.get("tests", []):
        result = _lab_run(code, case.get("input", ""), case.get("probe", ""), case.get("calls", []))
        missing = [name for name in case.get("requires", []) if name not in nodes]
        if case.get("nestedFor") and not nested_for:
            missing.append("巢狀 for 迴圈")
        if case.get("printKeyword"):
            if not any(case["printKeyword"] in call["keywords"] and (not case.get("printArgs") or call["args"] == case["printArgs"]) for call in result["printCalls"]):
                missing.append("print 的 " + case["printKeyword"] + " 參數")
        if case.get("printCount") is not None and result["printCount"] != case["printCount"]:
            missing.append("執行 " + str(case["printCount"]) + " 次 print")
        result.update({"name": case["name"], "input": case.get("input", ""), "expected": case["expected"], "missing": missing})
        result["passed"] = not result["error"] and not missing and all(call["passed"] for call in result["callResults"]) and _lab_matches(result["output"], case)
        results.append(result)
    return json.dumps({"results": results}, ensure_ascii=False)
