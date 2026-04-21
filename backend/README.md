# SafeBite Backend

This is the Node.js backend for the SafeBite project. It connects to an Arduino via Serial Port (COM24) and provides real-time sensor data to the frontend.

## Prerequisites

-   [Node.js](https://nodejs.org/) installed.
-   Arduino connected to **COM24**.

## Setup & Running

1.  Open a terminal in this directory (`d:\safebite\backend`).
2.  Install dependencies:
    ```bash
    npm install
    ```
3.  Start the server:
    ```bash
    npm start
    ```

The server will start at `http://localhost:3000`.

## Arduino Data Format

The backend expects the Arduino to send data over the Serial port in the following comma-separated format:
`gas_value,presence,storageDays`

Example Arduino code:
```cpp
void setup() {
  Serial.begin(9600);
}

void loop() {
  int gas = analogRead(A0);
  int presence = digitalRead(2); // 1 = food detected, 0 = no food
  int days = 3; // Mock value or use a counter
  
  Serial.print(gas);
  Serial.print(",");
  Serial.print(presence);
  Serial.print(",");
  Serial.println(days);
  
  delay(2000);
}
```
