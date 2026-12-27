# Decisions

The main choices in this project, and what each one costs.

## Email codes instead of SMS

SMS codes cost money for every message. Email is free, and the receptionist signs in only once a month.

**Cost:** someone without email cannot be staff.

## Server-Sent Events instead of WebSockets

Visitors only receive updates. They send something twice at most: when they join and when they leave. Server-Sent Events are made for this, they are normal HTTP, and browsers reconnect by themselves.

**Cost:** if visitors needed to send many messages, for example a chat, WebSockets would be the better choice.

## PostgreSQL passes on the news

Redis is the usual choice for telling several servers about a change. PostgreSQL can do it too, with `LISTEN` and `NOTIFY`, and the app already needs PostgreSQL.

**Cost:** each server keeps one database connection open for listening. Some hosted databases have a "pooled" address that does not support it, so the direct address must be used.

## Load the whole queue, change it, save the difference

Each change loads all tickets of the day. That sounds wasteful, but a busy clinic has about 100 tickets, and the rules stay simple and easy to test.

**Cost:** it would not suit a stadium with 50,000 tickets.

## No tickets without a server

The desk could store actions while the internet is down and send them later. But then the desk and the phones would show different numbers, which is the one thing a queue must not do. So the buttons are off until the connection is back.

**Cost:** during a long internet problem, the reception needs paper.

## Vue instead of React

The screens are small and mostly show changing data, which Vue does with little code. My other project, Promise Check, uses Next.js, so this one shows a second way.

## The names are deleted, not hidden

A clinic queue can say something about a person's health. Data that is gone cannot leak.

**Cost:** there is no history of visitors.

## This is not a new idea

Queue apps exist, for example TOKENN in India. What I wanted to get right is the difficult part: two people pressing at once, phones that lose their connection, and alerts that arrive once.
