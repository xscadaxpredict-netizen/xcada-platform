FROM node:20-bookworm

RUN apt-get update && apt-get install -y dos2unix build-essential unixodbc unixodbc-dev sqlite3 libsqlite3-dev

WORKDIR /usr/src/app/FUXA
ADD . /usr/src/app/FUXA

RUN dos2unix odbc/install_odbc_drivers.sh && chmod +x odbc/install_odbc_drivers.sh
WORKDIR /usr/src/app/FUXA/odbc
RUN ./install_odbc_drivers.sh
RUN cp odbcinst.ini /etc/odbcinst.ini

WORKDIR /usr/src/app/FUXA/server
RUN npm install
RUN npm install --build-from-source --sqlite=/usr/bin sqlite3

EXPOSE 1881

CMD [ "npm", "start" ]
