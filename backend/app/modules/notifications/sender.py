"""Sending messages to donors.

The rest of the app only knows the `NotificationSender` shape (the "adapter" idea).
Today we use MockSender, which just prints. Later you can write a real SMS or
WhatsApp sender with the same `send` method, and change only `get_sender()`.
"""
from typing import Protocol


class NotificationSender(Protocol):
    async def send(self, to_phone: str, message: str) -> None: ...


class MockSender:
    """Pretends to send an SMS: the message appears in the server terminal."""

    async def send(self, to_phone: str, message: str) -> None:
        masked = "*******" + to_phone[-3:]  # never print a whole phone number
        print(f"\n[MOCK SMS to {masked}] {message}\n", flush=True)


def get_sender() -> NotificationSender:
    return MockSender()
