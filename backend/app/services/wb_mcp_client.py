"""Small bridge from FastAPI to the free ru-marketplace-mcp stdio server."""

import asyncio
import json
import os
import subprocess
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parents[3]
CODEX_MCP_ROOT = Path.home() / ".codex" / "mcp-servers" / "ru-marketplace-mcp"
DEFAULT_COMMAND = PROJECT_ROOT / ".venv-ru-marketplace-mcp" / "Scripts" / "wb-mcp.exe"
if not DEFAULT_COMMAND.is_file():
    managed = list(CODEX_MCP_ROOT.glob("*/.venv/Scripts/wb-mcp.exe"))
    if managed:
        DEFAULT_COMMAND = managed[0]


def _read_message(stream) -> dict[str, Any]:
    # MCP stdio messages are newline-delimited JSON. The older Content-Length
    # framing leaves the reader blocked forever with current FastMCP servers.
    line = stream.readline()
    if not line:
        raise RuntimeError("WB MCP exited before responding")
    payload = json.loads(line.decode("utf-8"))
    return payload if isinstance(payload, dict) else {}


def _call_tool(command: str, args: list[str], env: dict[str, str], query: str, page: int) -> dict[str, Any]:
    process = subprocess.Popen([command, *args], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                               stderr=subprocess.DEVNULL, env=env)

    def send(method: str, params: dict[str, Any], request_id: int | None = None) -> None:
        message: dict[str, Any] = {"jsonrpc": "2.0", "method": method, "params": params}
        if request_id is not None:
            message["id"] = request_id
        raw = json.dumps(message, ensure_ascii=False).encode("utf-8")
        process.stdin.write(raw + b"\n")
        process.stdin.flush()

    try:
        send("initialize", {"protocolVersion": "2024-11-05", "capabilities": {},
                             "clientInfo": {"name": "wb-manager", "version": "1.0"}}, 1)
        while _read_message(process.stdout).get("id") != 1:
            pass
        send("notifications/initialized", {})
        send("tools/call", {"name": "wb_search", "arguments": {"query": query, "page": page}}, 2)
        return _read_tool_result(process, 2)

    finally:
        process.terminate()
        try:
            process.wait(timeout=3)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()


def _call_tool_sequence(command: str, args: list[str], env: dict[str, str],
                       calls: list[tuple[str, dict[str, Any]]]) -> list[dict[str, Any]]:
    """Initialize the MCP once, then run a small sequence of catalog calls."""
    process = subprocess.Popen([command, *args], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                               stderr=subprocess.DEVNULL, env=env)

    def send(method: str, params: dict[str, Any], request_id: int | None = None) -> None:
        message: dict[str, Any] = {"jsonrpc": "2.0", "method": method, "params": params}
        if request_id is not None:
            message["id"] = request_id
        raw = json.dumps(message, ensure_ascii=False).encode("utf-8")
        process.stdin.write(raw + b"\n")
        process.stdin.flush()

    try:
        send("initialize", {"protocolVersion": "2024-11-05", "capabilities": {},
                             "clientInfo": {"name": "wb-manager", "version": "1.0"}}, 1)
        while _read_message(process.stdout).get("id") != 1:
            pass
        send("notifications/initialized", {})
        results = []
        for request_id, (name, arguments) in enumerate(calls, start=2):
            send("tools/call", {"name": name, "arguments": arguments}, request_id)
            results.append(_read_tool_result(process, request_id))
        return results
    finally:
        process.terminate()
        try:
            process.wait(timeout=3)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()


def _read_tool_result(process: subprocess.Popen, request_id: int) -> dict[str, Any]:
    while True:
        response = _read_message(process.stdout)
        if response.get("id") != request_id:
            continue
        if "error" in response:
            raise RuntimeError("WB MCP tool call failed")
        result = response.get("result") or {}
        if result.get("isError"):
            detail = "; ".join(c.get("text", "") for c in result.get("content", []) if c.get("text"))
            raise RuntimeError(detail or "WB MCP tool call failed")
        structured = result.get("structuredContent")
        if isinstance(structured, dict):
            return structured
        for block in result.get("content", []):
            if block.get("type") == "text":
                try:
                    data = json.loads(block.get("text", ""))
                    if isinstance(data, dict):
                        return data
                except ValueError:
                    continue
        raise RuntimeError("WB MCP returned an unreadable response")


def _call_recommendations(command: str, args: list[str], env: dict[str, str]) -> list[dict[str, Any]]:
    process = subprocess.Popen([command, *args], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                               stderr=subprocess.DEVNULL, env=env)

    def send(method: str, params: dict[str, Any], request_id: int | None = None) -> None:
        message: dict[str, Any] = {"jsonrpc": "2.0", "method": method, "params": params}
        if request_id is not None:
            message["id"] = request_id
        raw = json.dumps(message, ensure_ascii=False).encode("utf-8")
        process.stdin.write(raw + b"\n")
        process.stdin.flush()

    try:
        send("initialize", {"protocolVersion": "2024-11-05", "capabilities": {},
                             "clientInfo": {"name": "wb-manager", "version": "1.0"}}, 1)
        while _read_message(process.stdout).get("id") != 1:
            pass
        send("notifications/initialized", {})
        send("tools/call", {"name": "wb_categories", "arguments": {"root": "top", "max_depth": 2}}, 2)
        categories = _read_tool_result(process, 2).get("items") or []

        feeds = []
        request_id = 3
        for category in _recommendation_categories(categories, limit=6):
            send("tools/call", {"name": "wb_category_products", "arguments": {
                "shard": category["shard"], "query": category["query"],
                "page": 1, "sort": "popular",
            }}, request_id)
            try:
                payload = _read_tool_result(process, request_id)
                feeds.append({"category": category["name"], "items": payload.get("items") or []})
            except Exception:
                # A stale or temporarily unavailable category must not discard the other live feeds.
                request_id += 1
                continue
            request_id += 1
        return feeds
    finally:
        process.terminate()
        try:
            process.wait(timeout=3)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()


def _recommendation_categories(nodes: list[dict[str, Any]], limit: int) -> list[dict[str, str]]:
    found: list[dict[str, str]] = []
    def walk(node: dict[str, Any]) -> None:
        if not isinstance(node, dict):
            return
        if node.get("shard") and node.get("query") and node.get("shard") != "blackhole":
            found.append({"name": str(node.get("name") or "Категория"), "shard": str(node["shard"]), "query": str(node["query"])})
            return
        for child in node.get("children") or []:
            walk(child)
    for node in nodes:
        walk(node)
    if not found:
        return []
    # Spread selections across the catalog tree so recommendations aren't from one section only.
    step = max(1, len(found) // limit)
    return found[::step][:limit]


async def recommend() -> list[dict[str, Any]]:
    command = os.getenv("WB_MCP_COMMAND", str(DEFAULT_COMMAND))
    if not Path(command).is_file():
        raise FileNotFoundError("WB MCP server executable was not found")
    args = json.loads(os.getenv("WB_MCP_ARGS", "[]"))
    timeout = float(os.getenv("WB_MCP_TIMEOUT_SECONDS", "45"))
    return await asyncio.wait_for(
        asyncio.to_thread(_call_recommendations, command, args, os.environ.copy()), timeout=timeout
    )


async def search(query: str, page: int = 1, transport: str | None = None) -> dict[str, Any]:
    command = os.getenv("WB_MCP_COMMAND", str(DEFAULT_COMMAND))
    if not Path(command).is_file():
        raise FileNotFoundError("WB MCP server executable was not found")
    args = json.loads(os.getenv("WB_MCP_ARGS", "[]"))
    timeout = float(os.getenv("WB_MCP_TIMEOUT_SECONDS", "45"))
    env = os.environ.copy()
    if transport:
        env["WB_TRANSPORT"] = transport
    return await asyncio.wait_for(
        asyncio.to_thread(_call_tool, command, args, env, query, page), timeout=timeout
    )


async def categories(root: str = "top", max_depth: int = 2) -> dict[str, Any]:
    command = os.getenv("WB_MCP_COMMAND", str(DEFAULT_COMMAND))
    if not Path(command).is_file():
        raise FileNotFoundError("WB MCP server executable was not found")
    args = json.loads(os.getenv("WB_MCP_ARGS", "[]"))
    timeout = float(os.getenv("WB_MCP_TIMEOUT_SECONDS", "45"))
    result = await asyncio.wait_for(asyncio.to_thread(
        _call_tool_sequence, command, args, os.environ.copy(),
        [("wb_categories", {"root": root, "max_depth": max_depth})],
    ), timeout=timeout)
    return result[0]


async def category_products(
    shard: str, query: str, pages: int = 3, category_name: str | None = None,
) -> tuple[list[dict[str, Any]], bool]:
    command = os.getenv("WB_MCP_COMMAND", str(DEFAULT_COMMAND))
    if not Path(command).is_file():
        raise FileNotFoundError("WB MCP server executable was not found")
    args = json.loads(os.getenv("WB_MCP_ARGS", "[]"))
    timeout = float(os.getenv("WB_MCP_TIMEOUT_SECONDS", "45"))
    calls = [("wb_category_products", {"shard": shard, "query": query, "page": page, "sort": "popular"})
             for page in range(1, pages + 1)]
    try:
        results = await asyncio.wait_for(asyncio.to_thread(
            _call_tool_sequence, command, args, os.environ.copy(), calls,
        ), timeout=timeout)
    except Exception as exc:
        # WB may refuse its public category JSON feed with HTTP 403 while the
        # rendered catalog remains readable. Search the selected category in
        # the operator's Chrome (the MCP connector's supported DOM transport).
        error_text = str(exc).lower()
        search_term = (category_name or "").split("/")[-1].strip()
        if "403" not in error_text or not search_term or search_term.lower() == "ниша":
            raise
        fallback = await search(search_term, page=1, transport="dom")
        fallback_items = fallback.get("items") or []
        if not fallback_items:
            raise RuntimeError("WB категорияро маҳдуд кард ва ҷустуҷӯи браузерӣ маҳсулот надод") from exc
        return [item for item in fallback_items if isinstance(item, dict)], True
    products: list[dict[str, Any]] = []
    seen_ids: set[int] = set()
    for result in results:
        for item in result.get("items") or []:
            if not isinstance(item, dict):
                continue
            item_id = item.get("nm_id") or item.get("id") or item.get("nmId")
            try:
                numeric_id = int(item_id)
            except (TypeError, ValueError):
                continue
            if numeric_id not in seen_ids:
                seen_ids.add(numeric_id)
                products.append(item)
        if not result.get("has_more", True):
            break
    return products, False


async def review_sample(nm_id: int, limit: int = 100) -> dict[str, Any]:
    command = os.getenv("WB_MCP_COMMAND", str(DEFAULT_COMMAND))
    if not Path(command).is_file():
        raise FileNotFoundError("WB MCP server executable was not found")
    args = json.loads(os.getenv("WB_MCP_ARGS", "[]"))
    timeout = float(os.getenv("WB_MCP_TIMEOUT_SECONDS", "45"))
    # WB indexes review pools by imt_id, so resolve the product root first.
    calls = [
        ("wb_root_info", {"nm_id": nm_id}),
    ]
    first = await asyncio.wait_for(asyncio.to_thread(
        _call_tool_sequence, command, args, os.environ.copy(), calls,
    ), timeout=timeout)
    imt_id = first[0].get("imt_id")
    if not imt_id:
        raise RuntimeError("Wildberries карточкада отзывҳои таҳлилшаванда ёфт нашуданд")
    second = await asyncio.wait_for(asyncio.to_thread(
        _call_tool_sequence, command, args, os.environ.copy(),
        [("wb_reviews", {"imt_id": int(imt_id), "limit": limit, "sort": "recent"})],
    ), timeout=timeout)
    return second[0]
