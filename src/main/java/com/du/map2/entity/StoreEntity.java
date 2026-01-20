package com.du.map2.entity;

import jakarta.persistence.*;

import org.locationtech.jts.geom.Point;

@Entity
@Table(name = "store")
public class StoreEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;

    @Column(columnDefinition = "geometry(Point,4326)")
    private Point geom;

    public Point getGeom() {
        return geom;
    }

}