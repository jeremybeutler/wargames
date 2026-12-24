package org.wargames.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** One order in a Saturnine battle. Kept apart from the table itself, so a long battle only ever adds rows. */
@Entity
@Table(name = "saturnine_orders", uniqueConstraints = @UniqueConstraint(columnNames = {"gameCode", "orderNumber"}))
public class SaturnineOrder {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(length = 6, nullable = false)
    private String gameCode;

    /** 1 for the first order of the battle, then up by one. Every device plays them in this order. */
    @Column(nullable = false)
    private int orderNumber;

    /** The seat that gave it, or empty when the server itself did. */
    @Column(length = 20, nullable = false)
    private String seat;

    /** The dice: a random value nobody could know before the order was given. */
    @Column(length = 40, nullable = false)
    private String roll;

    @JdbcTypeCode(SqlTypes.LONG32VARCHAR)
    @Column(nullable = false)
    private String body;

    protected SaturnineOrder() {}

    public SaturnineOrder(String gameCode, int number, String seat, String roll, String body) {
        this.gameCode = gameCode;
        this.orderNumber = number;
        this.seat = seat;
        this.roll = roll;
        this.body = body;
    }

    public int getOrderNumber() { return orderNumber; }
    public String getSeat() { return seat; }
    public String getRoll() { return roll; }
    public String getBody() { return body; }
}
